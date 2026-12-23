"""Product catalog and hosted checkout."""
from urllib.parse import quote
from .client import RailorPayClient


def _path(product_id: str) -> str:
    return "/api/products/" + quote(product_id, safe="")


class Products:
    def __init__(self, client: RailorPayClient):
        self._client = client

    def create(self, name: str, price: str, **fields):
        return self._client.request("/api/products", "POST", {"name": name, "price": price, **fields})

    def list(self, limit: int = 50, offset: int = 0, project_id: str = None):
        params = {"limit": limit, "offset": offset}
        if project_id:
            params["projectId"] = project_id
        return self._client.request("/api/products", params=params)

    def get(self, product_id: str):
        return self._client.request(_path(product_id))

    def update(self, product_id: str, **fields):
        return self._client.request(_path(product_id), "PATCH", fields)

    def archive(self, product_id: str):
        return self.update(product_id, active=False)

    def checkout(self, product_id: str, quantity: int = 1, **fields):
        return self._client.request(_path(product_id) + "/checkout", "POST", {"quantity": quantity, **fields})
