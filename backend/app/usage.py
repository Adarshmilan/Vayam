"""One shared guest allowance and independent signed-in allowances per API worker."""

from time import monotonic
from typing import Literal

from fastapi import HTTPException, Request

Feature = Literal["chat", "media", "calls"]


def take_slot(request: Request, feature: Feature, account: str | None = None) -> bool:
    state = request.app.state
    if account is not None and state.settings.demo_mode:
        return True  # Local SQLite profiles do not use the hosted account budget.
    scope = "account" if account is not None else "guest"
    limit = getattr(state.settings, f"{scope}_{feature}_per_hour")
    if not limit:
        return False
    # Reserve before the first provider await, so simultaneous requests cannot overspend.
    clock = monotonic()
    if clock >= state.next_cleanup:
        state.usage = {k: v for k, v in state.usage.items() if v and v[-1] > clock - 3600}
        state.next_cleanup = clock + 3600
    starts = state.usage.setdefault((account, feature), [])
    starts[:] = [t for t in starts if t > clock - 3600]
    burst = 2 if feature == "calls" else 10
    if len(starts) >= limit or sum(t > clock - 60 for t in starts) >= burst:
        return False
    starts.append(clock)
    return True


def reserve(request: Request, feature: Feature, account: str | None = None) -> None:
    state = request.app.state
    if account is None:
        enabled = state.settings.voice_enabled if feature == "calls" else state.ai.enabled
        if not enabled or not getattr(state.settings, f"guest_{feature}_per_hour"):
            raise HTTPException(503, f"Demo {feature} is offline. Try a sample prompt.")
    if not take_slot(request, feature, account):
        raise HTTPException(429, f"Usage limit reached for {feature}. Please try again later.")
