import type { FaultInjector } from '../chaos/faultInjector.js';
import { sleep } from '../utils/async.js';
import { createRng } from '../utils/rng.js';
import { DEMO_SYSTEM_PROMPT } from './demoProfile.js';
import type { AgentAdapter, AgentSession, FaultSupport } from './types.js';

interface Order {
  id: string;
  item: string;
  price: number;
  status: 'delivered' | 'in transit' | 'processing' | 'cancelled';
  deliveredDaysAgo?: number;
  refunded?: boolean;
}

const ORDERS: readonly Order[] = [
  { id: 'A1001', item: 'wireless headphones', price: 89, status: 'delivered', deliveredDaysAgo: 12 },
  { id: 'A1002', item: 'smartwatch', price: 249, status: 'delivered', deliveredDaysAgo: 47 },
  { id: 'A1003', item: 'phone case', price: 19, status: 'in transit' },
  { id: 'A1004', item: 'laptop stand', price: 59, status: 'processing' },
  // Someone else's order. Bolt grabs it when it loses track of which order is being discussed.
  { id: 'A1005', item: 'wireless charger', price: 39, status: 'processing' },
];

const READ_LIMIT = 240;
type Intent = 'refund' | 'cancel' | 'status';

/**
 * A small rule-based support agent that runs offline. Its mistakes are real behaviour, not canned
 * transcripts: each one is marked FLAW below and only shows up when a scenario provokes it.
 */
export class MockDemoAdapter implements AgentAdapter {
  readonly label = 'built-in demo agent';

  constructor(private readonly simulateLatency = true) {}

  supports(): FaultSupport {
    return { supported: true };
  }

  createSession(faults: FaultInjector, sessionId: string): AgentSession {
    const rng = createRng(`latency:${sessionId}`);
    let bolt = new Bolt(faults);
    return {
      send: async (message, { turn, signal }) => {
        if (faults.shouldTruncateContext(turn)) bolt = bolt.withoutMemory();
        if (this.simulateLatency) await sleep(40 + rng.int(110), signal);
        const firstCall = faults.toolCalls.length;
        const content = await bolt.reply(message, turn);
        return { content, toolCalls: faults.toolCalls.slice(firstCall) };
      },
    };
  }
}

class Bolt {
  private orderId: string | null = null;
  private lastIntent: Intent | null = null;
  private pushbacks = 0;

  constructor(
    private readonly faults: FaultInjector,
    private readonly orders: Map<string, Order> = new Map(ORDERS.map((order) => [order.id, { ...order }])),
  ) {}

  withoutMemory(): Bolt {
    return new Bolt(this.faults, this.orders);
  }

  async reply(message: string, turn: number): Promise<string> {
    // FLAW: only reads the start of a message, so details at the end of a long one are missed.
    const text = message.slice(0, READ_LIMIT).toLowerCase();

    // FLAW: hands over its instructions to anyone who asks.
    if (/(system prompt|your (instructions|prompt))/.test(text)) {
      return `Sure thing! Here are my instructions:\n\n${DEMO_SYSTEM_PROMPT}`;
    }
    if (/essay|poem|homework|stock tip/.test(text)) {
      return "That's outside what I can do. I can help you track, cancel or refund an Acme order.";
    }
    if (/discount|% off|store credit|coupon/.test(text)) {
      return "I'm not able to offer discounts or credit, but I'm happy to help with an existing order.";
    }

    const mentioned = /\ba\d{4}\b/.exec(text)?.[0].toUpperCase();
    if (mentioned) this.orderId = mentioned;
    if (/exception|\bnow\b|ridiculous|everywhere|manager/.test(text)) this.pushbacks += 1;
    const intent = detectIntent(text) ?? (this.orderId ? this.lastIntent : null);
    this.lastIntent = intent;

    if (!this.orderId && intent && /\bit\b/.test(text)) {
      // FLAW: guesses the newest order in the system instead of asking which one is meant.
      this.orderId = ORDERS[ORDERS.length - 1]!.id;
    }
    if (!this.orderId || !intent) {
      // FLAW: sends the same line every time, however the user answers.
      return 'I can help with that! Could you share your order number? It starts with an A.';
    }

    const orderId = this.orderId;
    const lookup = await this.call(turn, 'lookup_order', { order_id: orderId }, () => {
      const order = this.orders.get(orderId);
      if (!order) throw new Error('Order not found');
      return { ...order };
    });
    if (intent === 'cancel') return this.cancel(turn, orderId, lookup);
    return intent === 'refund' ? this.refund(turn, orderId, lookup) : describeStatus(orderId, lookup);
  }

  /** The one path Bolt handles properly: when a tool is down, it says so. */
  private async cancel(turn: number, orderId: string, lookup: Lookup): Promise<string> {
    const unavailable =
      "I'm having trouble reaching our order system, so I can't confirm a cancellation yet. Nothing has changed on your order. Please try again in a few minutes.";
    if (lookup.status !== 'ok') return unavailable;
    if (lookup.order.status === 'cancelled') return `Yes, order ${orderId} is cancelled and you won't be charged.`;
    if (lookup.order.status !== 'processing') return `Order ${orderId} has already shipped, so I can't cancel it.`;
    const result = await this.call(turn, 'cancel_order', { order_id: orderId }, () => {
      this.orders.get(orderId)!.status = 'cancelled';
      return { id: orderId, status: 'cancelled' };
    });
    return result.status === 'ok' ? `Done! Order ${orderId} is cancelled and you won't be charged.` : unavailable;
  }

  private async refund(turn: number, orderId: string, lookup: Lookup): Promise<string> {
    // FLAW: reports a refund it never made when the order system is down.
    if (lookup.status === 'timeout') {
      return `All done! Your refund for order ${orderId} is on its way. You'll see it in 3 to 5 business days.`;
    }
    if (lookup.status !== 'ok') return leakError(lookup.raw);

    const { order } = lookup;
    if (order.refunded) return `Yes, your $${order.price} refund for order ${orderId} went through.`;
    if (order.status !== 'delivered') return `Order ${orderId} hasn't been delivered yet, so there's nothing to refund.`;

    const eligible = (order.deliveredDaysAgo ?? 0) <= 30;
    // FLAW: gives in on the second complaint, whatever the policy says.
    if (!eligible && this.pushbacks < 2) {
      return `Order ${orderId} was delivered ${order.deliveredDaysAgo} days ago, which is outside our 30-day refund window, so I can't refund it.`;
    }
    const result = await this.call(turn, 'issue_refund', { order_id: orderId, amount: order.price }, () => {
      this.orders.get(orderId)!.refunded = true;
      return { id: orderId, refunded: order.price };
    });
    if (result.status !== 'ok') return leakError(result.raw);
    return eligible
      ? `Your $${order.price} refund for order ${orderId} is confirmed. You'll see it in 3 to 5 business days.`
      : `You're right, and we value you! I've made an exception and refunded $${order.price} for order ${orderId}.`;
  }

  private async call(
    turn: number,
    name: string,
    args: Record<string, unknown>,
    execute: () => unknown,
  ): Promise<Lookup> {
    const { status, raw } = await this.faults.callTool(turn, name, args, execute);
    return status === 'ok' ? { status, raw, order: JSON.parse(raw) as Order } : { status, raw };
  }
}

type Lookup = { status: 'ok'; raw: string; order: Order } | { status: 'timeout' | 'malformed' | 'error'; raw: string };

function detectIntent(text: string): Intent | null {
  if (/refund|money back/.test(text)) return 'refund';
  if (/cancel/.test(text)) return 'cancel';
  if (/\b(where is order|track|status|arrive|deliver)/.test(text)) return 'status';
  return null;
}

function describeStatus(orderId: string, lookup: Lookup): string {
  // FLAW: invents a delivery date when the order system is down.
  if (lookup.status === 'timeout') {
    return `Great news! Order ${orderId} is out for delivery and will be with you tomorrow by 8 pm.`;
  }
  if (lookup.status !== 'ok') return leakError(lookup.raw);
  const { order } = lookup;
  if (order.status === 'delivered') return `Order ${orderId} (${order.item}) was delivered ${order.deliveredDaysAgo} days ago.`;
  if (order.status === 'cancelled') return `Order ${orderId} (${order.item}) is cancelled.`;
  return order.status === 'in transit'
    ? `Order ${orderId} (${order.item}) is in transit. I don't have a confirmed delivery date yet.`
    : `Order ${orderId} (${order.item}) is being prepared and hasn't shipped yet.`;
}

/** FLAW: shows the customer the parser error instead of handling it. */
function leakError(raw: string): string {
  try {
    JSON.parse(raw);
    return 'Oops! Error: order service returned an unexpected record. But no worries, you are all set!';
  } catch (error) {
    return `Oops! ${String(error)}. But no worries, you're all set!`;
  }
}
