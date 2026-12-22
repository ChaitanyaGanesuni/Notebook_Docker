"""CPU stand-in for flash_attn.modules.mha.MHA (cross-attention case used by UniRig's skin model).
Keeps flash-attn's parameter names (Wq, Wkv, out_proj) so the released checkpoint loads unchanged."""
import torch, torch.nn as nn, torch.nn.functional as F
class MHA(nn.Module):
    def __init__(self, embed_dim, num_heads, cross_attn=False, bias=True, **kw):
        super().__init__(); self.h = num_heads; self.d = embed_dim // num_heads; self.cross = cross_attn
        if cross_attn: self.Wq = nn.Linear(embed_dim, embed_dim, bias=bias); self.Wkv = nn.Linear(embed_dim, 2 * embed_dim, bias=bias)
        else: self.Wqkv = nn.Linear(embed_dim, 3 * embed_dim, bias=bias)
        self.out_proj = nn.Linear(embed_dim, embed_dim, bias=bias)
    def forward(self, x, x_kv=None, **kw):
        B, L, E = x.shape
        if self.cross:
            kv = x if x_kv is None else x_kv; q = self.Wq(x); k, v = self.Wkv(kv).chunk(2, dim=-1)
        else: q, k, v = self.Wqkv(x).chunk(3, dim=-1)
        sh = lambda t: t.reshape(t.shape[0], t.shape[1], self.h, self.d).transpose(1, 2)
        o = F.scaled_dot_product_attention(sh(q), sh(k), sh(v)).transpose(1, 2).reshape(B, L, E)
        return self.out_proj(o)
