"""Shared guest budgets for a single API process. No identities or family records."""

from time import monotonic

from fastapi import HTTPException, Request


def reserve(request: Request, feature: str, limit: int) -> None:
    if not limit:
        raise HTTPException(503, f"Demo {feature} is offline. Try a sample prompt.")
    # Reserve before the first provider await, so simultaneous requests cannot overspend.
    clock = monotonic()
    starts = request.app.state.guest_requests.setdefault(feature, [])
    starts[:] = [t for t in starts if t > clock - 3600]
    burst = 2 if feature == "calls" else 10
    if len(starts) >= limit or sum(t > clock - 60 for t in starts) >= burst:
        raise HTTPException(429, f"Demo {feature} is busy. Please try again later.")
    starts.append(clock)
