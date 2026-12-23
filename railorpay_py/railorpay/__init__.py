"""
railorpay Python SDK

Official RailorPay Python SDK for accepting stablecoin payments.

Documentation: https://pay.railor.xyz/docs
"""

import os
from .client import RailorPayClient, RailorPayError
from .payments import Payments
from .products import Products
from .projects import Projects
from .webhooks import Webhooks
from typing import Dict, Any

__version__ = "0.6.0"


class RailorPay:
    """Main SDK class for railorpay."""
    
    def __init__(self, api_key: str, base_url: str = "https://pay.railor.xyz"):
        """
        Initialize the RailorPay client.
        
        Args:
            api_key: Your RailorPay API key
            base_url: Optional base URL (defaults to https://pay.railor.xyz)
        """
        self._client = RailorPayClient(api_key, base_url)
        self.products = Products(self._client)
        self.payments = Payments(self._client)
        self.projects = Projects(self._client)
        self.webhooks = Webhooks(self._client)
    
    def ping(self) -> Dict[str, Any]:
        """
        Ping the RailorPay API to verify connectivity.
        
        Returns:
            dict: {"status": "ok", "timestamp": "..."} if successful
            
        Example:
            >>> railorpay = RailorPay("your-api-key")
            >>> result = railorpay.ping()
            >>> print(result["status"])
            "ok"
        """
        return self._client.ping()

    def me(self) -> Dict[str, Any]:
        """What this key is: its business, project, mode and permissions."""
        return self._client.request("/api/me")


def checkout(amount: str, currency: str = "USDC") -> str:
    """Create a hosted checkout from a server process and return its URL."""
    key = (os.getenv("RAILOR_PAY_SECRET_KEY") or os.getenv("RAILOR_PAY_KEY") or "").strip()
    if not key:
        raise RailorPayError("Set RAILOR_PAY_SECRET_KEY on your server.")
    pay = RailorPay(key, os.getenv("RAILOR_PAY_BASE_URL") or "https://pay.railor.xyz")
    payment = pay.payments.create(amount=amount, currency=currency)
    if not payment.get("checkout_url"):
        raise RailorPayError("Railor Pay returned no checkout URL.")
    return payment["checkout_url"]



__all__ = ["checkout", "RailorPay", "RailorPayClient", "RailorPayError", "Payments"]
