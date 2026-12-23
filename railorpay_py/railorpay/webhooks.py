"""Webhook subscriptions. Needs a live key with webhooks:manage."""
from typing import List, Optional
from urllib.parse import quote
from .client import RailorPayClient


class Webhooks:
    def __init__(self, client: RailorPayClient):
        self._client = client

    def create(self, url: str, events: List[str], project_id: Optional[str] = None):
        """The signing secret is in this answer only. Store it on your server."""
        return self._client.request("/api/webhooks/subscriptions", "POST", {"url": url, "events": events, "projectId": project_id})

    def list(self):
        return self._client.request("/api/webhooks/subscriptions")

    def remove(self, subscription_id: str):
        return self._client.request("/api/webhooks/subscriptions/" + quote(subscription_id, safe=""), "DELETE")
