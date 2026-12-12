"""HTTP client for railorpay API requests."""

import json
from typing import Any, Dict, Optional
from datetime import datetime
import requests


class RailorPayError(Exception):
    """Base exception for railorpay errors."""
    pass


class RailorPayClient:
    """HTTP client for making requests to the railorpay API."""
    
    def __init__(self, api_key: str, base_url: str = "https://pay.railor.xyz"):
        """
        Initialize the RailorPay client.
        
        Args:
            api_key: Your RailorPay API key
            base_url: Base URL for the API (defaults to https://pay.railor.xyz)
        """
        self.api_key = api_key
        self.base_url = base_url.rstrip('/')
        self.session = requests.Session()
        self.session.headers.update({
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}"
        })
    
    def request(
        self, 
        path: str, 
        method: str = "GET", 
        data: Optional[Dict[str, Any]] = None,
        **kwargs
    ) -> Any:
        """
        Make an HTTP request to the railorpay API.
        
        Args:
            path: API endpoint path (e.g., "/api/payments/create")
            method: HTTP method (GET, POST, etc.)
            data: Request body data (will be JSON encoded)
            **kwargs: Additional arguments to pass to requests
            
        Returns:
            Parsed JSON response
            
        Raises:
            RailorPayError: If the request fails
        """
        url = f"{self.base_url}{path}"
        kwargs.setdefault("timeout", 30)
        
        try:
            if method.upper() == "GET":
                response = self.session.get(url, **kwargs)
            elif method.upper() == "POST":
                response = self.session.post(
                    url, 
                    json=data, 
                    **{k: v for k, v in kwargs.items() if k != "params"}
                )
            elif method.upper() == "PUT":
                response = self.session.put(
                    url, 
                    json=data, 
                    **{k: v for k, v in kwargs.items() if k != "params"}
                )
            elif method.upper() == "DELETE":
                response = self.session.delete(url, **kwargs)
            else:
                response = self.session.request(
                    method, 
                    url, 
                    json=data, 
                    **kwargs
                )
            
            # Handle errors
            if not response.ok:
                error_text = response.text
                try:
                    error_data = response.json()
                    error_message = error_data.get("error", error_data.get("message", error_text))
                except (json.JSONDecodeError, ValueError):
                    error_message = error_text or f"HTTP {response.status_code}: {response.reason}"
                
                raise RailorPayError(f"HTTP {response.status_code}: {error_message}")
            
            # Return parsed JSON
            return response.json()
            
        except requests.exceptions.RequestException as e:
            raise RailorPayError(f"Request failed: {str(e)}")
        except json.JSONDecodeError as e:
            raise RailorPayError(f"Invalid JSON response: {str(e)}")
    
    def ping(self) -> Dict[str, Any]:
        """
        Ping the RailorPay API to verify connectivity.
        
        Returns:
            dict: {"status": "ok", "timestamp": "..."} if successful
            
        Example:
            >>> result = client.ping()
            >>> print(result["status"])
            "ok"
        """
        try:
            response = self.session.get(
                f"{self.base_url}/api/health",
                timeout=10
            )
            
            if response.ok:
                return response.json()
            
            return {
                "status": "error",
                "timestamp": datetime.utcnow().isoformat() + "Z"
            }
        except Exception:
            return {
                "status": "error",
                "timestamp": datetime.utcnow().isoformat() + "Z"
            }
