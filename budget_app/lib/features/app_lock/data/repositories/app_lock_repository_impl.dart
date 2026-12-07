import 'dart:convert';
import 'dart:math';
import 'package:crypto/crypto.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:local_auth/local_auth.dart';
import '../../domain/services/auth_service.dart';
export '../../domain/repositories/app_lock_repository.dart';

class AuthServiceImpl implements AuthService {
  final FlutterSecureStorage _secureStorage;
  final LocalAuthentication _localAuth;

  static const String _pinHashKey = 'app_lock_pin_hash';
  static const String _pinSaltKey = 'app_lock_pin_salt';
  static const int _kdfIterations = 10000;
  static const String _v2Prefix = 'v2:';

  AuthServiceImpl({
    FlutterSecureStorage? secureStorage,
    LocalAuthentication? localAuth,
  }) : _secureStorage =
           secureStorage ??
           const FlutterSecureStorage(
             aOptions: AndroidOptions(),
             iOptions: IOSOptions(
               accessibility: KeychainAccessibility.first_unlock_this_device,
             ),
           ),
       _localAuth = localAuth ?? LocalAuthentication();

  /// Generates a cryptographically random salt.
  String _generateSalt() {
    final random = Random.secure();
    final bytes = List<int>.generate(16, (_) => random.nextInt(256));
    return base64.encode(bytes);
  }

  /// Hashes [pin] with the given [salt] using 10,000 rounds of HMAC-SHA256.
  String _hashPinV2(String pin, String salt) {
    final hmac = Hmac(sha256, utf8.encode(pin));
    List<int> block = hmac.convert(utf8.encode('$salt:1')).bytes;
    final List<int> derived = List<int>.from(block);
    for (int i = 1; i < _kdfIterations; i++) {
      block = hmac.convert(block).bytes;
      for (int j = 0; j < derived.length; j++) {
        derived[j] ^= block[j];
      }
    }
    return '$_v2Prefix${base64.encode(derived)}';
  }

  /// Legacy single-round SHA-256 hash for backward compatibility.
  String _hashPinLegacy(String pin, String salt) {
    final bytes = utf8.encode(pin + salt);
    return sha256.convert(bytes).toString();
  }

  @override
  Future<bool> isBiometricAvailable() async {
    try {
      final canCheck = await _localAuth.canCheckBiometrics;
      final isDeviceSupported = await _localAuth.isDeviceSupported();
      return canCheck && isDeviceSupported;
    } catch (e) {
      return false;
    }
  }

  @override
  Future<bool> authenticateWithBiometrics() async {
    try {
      return await _localAuth.authenticate(
        localizedReason: 'Authenticate to access Budget App',
        options: const AuthenticationOptions(
          stickyAuth: true,
          biometricOnly: false, // Allow fallback to PIN
        ),
      );
    } catch (e) {
      return false;
    }
  }

  static bool _constantTimeEquals(String a, String b) {
    final bytesA = utf8.encode(a);
    final bytesB = utf8.encode(b);
    if (bytesA.length != bytesB.length) return false;
    var diff = 0;
    for (var i = 0; i < bytesA.length; i++) {
      diff |= bytesA[i] ^ bytesB[i];
    }
    return diff == 0;
  }

  @override
  Future<bool> verifyPin(String pin) async {
    final storedHash = await _secureStorage.read(key: _pinHashKey);
    final storedSalt = await _secureStorage.read(key: _pinSaltKey);
    if (storedHash == null || storedSalt == null) return false;
    if (storedHash.startsWith(_v2Prefix)) {
      return _constantTimeEquals(storedHash, _hashPinV2(pin, storedSalt));
    }
    final isLegacyValid = _constantTimeEquals(
      storedHash,
      _hashPinLegacy(pin, storedSalt),
    );
    if (isLegacyValid) {
      // Transparently upgrade legacy hash to v2 KDF
      await _secureStorage.write(
        key: _pinHashKey,
        value: _hashPinV2(pin, storedSalt),
      );
    }
    return isLegacyValid;
  }

  @override
  Future<void> savePin(String pin) async {
    final salt = _generateSalt();
    final hash = _hashPinV2(pin, salt);
    await _secureStorage.write(key: _pinHashKey, value: hash);
    await _secureStorage.write(key: _pinSaltKey, value: salt);
  }

  @override
  Future<bool> hasPin() async {
    final hash = await _secureStorage.read(key: _pinHashKey);
    return hash != null && hash.isNotEmpty;
  }

  @override
  Future<void> clearPin() async {
    await _secureStorage.delete(key: _pinHashKey);
    await _secureStorage.delete(key: _pinSaltKey);
  }
}
