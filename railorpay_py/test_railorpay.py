"""
Simple tests for railorpay Python SDK.
Run with: python test_railorpay.py
"""

import sys
from railorpay import RailorPay, RailorPayError

def test_import():
    """Test that the package can be imported."""
    print("[OK] Package imports successfully")
    return True

def test_initialization():
    """Test that RailorPay can be initialized."""
    try:
        railorpay = RailorPay("test-api-key")
        assert railorpay.payments is not None
        print("[OK] RailorPay initializes correctly")
        return True
    except Exception as e:
        print(f"[FAIL] Failed to initialize RailorPay: {e}")
        return False

def test_custom_base_url():
    """Test that custom base URL works."""
    try:
        railorpay = RailorPay("test-api-key", base_url="http://localhost:3000")
        assert railorpay.payments.client.base_url == "http://localhost:3000"
        print("[OK] Custom base URL works")
        return True
    except Exception as e:
        print(f"[FAIL] Custom base URL test failed: {e}")
        return False

def run_tests():
    """Run all tests."""
    print("Running railorpay Python SDK tests...\n")
    
    tests = [
        test_import,
        test_initialization,
        test_custom_base_url,
    ]
    
    passed = 0
    failed = 0
    
    for test in tests:
        try:
            if test():
                passed += 1
            else:
                failed += 1
        except Exception as e:
            print(f"[FAIL] Test {test.__name__} raised exception: {e}")
            failed += 1
        print()
    
    print(f"Results: {passed} passed, {failed} failed")
    
    if failed > 0:
        sys.exit(1)
    else:
        print("All tests passed! [OK]")
        return 0

if __name__ == "__main__":
    run_tests()

