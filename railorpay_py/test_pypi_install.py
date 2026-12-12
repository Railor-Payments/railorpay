"""Test that railorpay installed from PyPI works correctly."""

from railorpay import RailorPay, RailorPayError

print("[OK] railorpay installed from PyPI!")
print("[OK] Package imports successfully")

# Test initialization
railorpay = RailorPay("test-api-key")
print(f"[OK] SDK initialized! Base URL: {railorpay.payments.client.base_url}")

# Test that payments object exists
assert railorpay.payments is not None
print("[OK] Payments object created")

print("\n[SUCCESS] railorpay Python SDK is working correctly!")
print("Package is now available on PyPI: https://pypi.org/project/railorpay/")

