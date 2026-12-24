# Design

## The idea: your voice brings the light

People who freeze when they speak experience silence as failure. SpeakUp shows the opposite: silence is only night, and speaking brings the day.

- The microphone is a **sun** on a horizon made of **voice lines**.
- While you speak, the sky warms and the lines rise with your real loudness. While your partner speaks, everything turns cool blue.
- On the home screen the sky is your daily goal. It starts before dawn and is full day once your minutes are spoken.
- Every session is drawn from the real sound of your voice, so you recognise it by its shape.

## Rules

1. **Warm is you, cool is your partner.** Outside the sky, orange always means "you speaking". It is never decoration.
2. **One line in the light.** In a conversation the partner's latest line is large and lights up word by word as it is spoken. Everything before it steps back.
3. **Never pretend.** The learner's lines follow the microphone. The partner's move at a steady pace because that sound is not measured. A missed day in a chart is dashed because nothing is known about it.
4. **One thing to tap.** Each speaking screen has one large sun. Its label always says what a tap does.
5. **Feedback in three parts:** what to say instead, how it sounded, and the scores.

## Where it lives (`apps/mobile/src`)

| | |
|---|---|
| `sky/shader.ts`, `sky/Sky.tsx` | The sky and voice lines, one small shader drawn on the graphics chip. Without one, a plain gradient takes over |
| `sky/light.ts` | Sky colours from night (0) to day (1), and which text colour reads well on them |
| `ui/theme.tsx` | Colours for light and dark, typefaces, spacing |
| `ui/motion.tsx` | All movement: rise, pop, press, count, reveal |
| `ui/Sun.tsx`, `ui/Voiceprint.tsx`, `ui/SpokenLine.tsx`, `ui/Motif.tsx` | The microphone, the shape of a voice, the line being spoken, the drawing of each way to practise |
| `scripts/icons.mjs`, `scripts/ui-icons.mjs` | Draw the app icons, and collect the interface icons in use |

## Motion

Movement explains a change: who is speaking, what is new, where something came from. Entrances take about 0.6 seconds once. Only the visible screen is animated, and slow devices draw every second frame so that touch and speech keep their time. With "reduce motion" switched on in the phone or browser, everything appears at once and the sky stands still.

## Reading and touch

- Text on the sky changes colour with the sky, at the moment the sky passes, and the sky never rests between day and night where neither colour reads well.
- Controls are at least 44 points high and have spoken labels. Meaning never depends on colour alone: corrections are struck through or highlighted, stressed words are underlined, long pauses carry their length.
- Text size follows the phone. The horizon moves down when the words need more room.

## Licences

Typefaces Gabarito and Instrument Sans: SIL Open Font License. Icons from [Phosphor](https://phosphoricons.com): MIT.
