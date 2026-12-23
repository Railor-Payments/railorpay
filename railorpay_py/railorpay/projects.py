"""Projects inside a business, and their domains."""
from urllib.parse import quote
from .client import RailorPayClient


def _path(project_id: str) -> str:
    return "/api/projects/" + quote(project_id, safe="")


class Projects:
    def __init__(self, client: RailorPayClient):
        self._client = client

    def create(self, name: str, **fields):
        """Optional fields: domain, logoUrl, color ("#rrggbb"), supportEmail."""
        return self._client.request("/api/projects", "POST", {"name": name, **fields})

    def list(self):
        return self._client.request("/api/projects")

    def get(self, project_id: str):
        return self._client.request(_path(project_id))

    def update(self, project_id: str, **fields):
        return self._client.request(_path(project_id), "PATCH", fields)

    def verify_domain(self, project_id: str):
        """Look for the code on the domain. Raises RailorPayError until it is found."""
        return self._client.request(_path(project_id) + "/verify-domain", "POST", {})

    def archive(self, project_id: str):
        """Stop the project's keys, products and webhooks. Past payments stay."""
        return self._client.request(_path(project_id), "DELETE")
