"""Loaded automatically when this folder is on PYTHONPATH (UniRig on the CPU only).
spconv's CPU kernels can't fuse bias/activation into indice_conv; do the same maths as two steps instead."""
try:
    import torch, spconv.pytorch.ops as _ops
    from cumm import tensorview as _tv
    _orig = _ops.indice_conv
    def _indice_conv(features, filters, *a, bias=None, act_alpha=0.0, act_beta=0.0, act_type=_tv.gemm.Activation.None_, **k):
        if features.is_cuda or (bias is None and act_type == _tv.gemm.Activation.None_):
            return _orig(features, filters, *a, bias=bias, act_alpha=act_alpha, act_beta=act_beta, act_type=act_type, **k)
        out = _orig(features, filters, *a, **k)
        if bias is not None: out = out + bias
        A = _tv.gemm.Activation
        if act_type == A.ReLU: out = torch.relu(out)
        elif act_type == A.LeakyReLU: out = torch.nn.functional.leaky_relu(out, act_alpha)
        elif act_type == A.Sigmoid: out = torch.sigmoid(out)
        return out
    _ops.indice_conv = _indice_conv
except Exception:
    pass
