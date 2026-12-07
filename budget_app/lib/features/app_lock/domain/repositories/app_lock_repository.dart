import '../entities/app_lock_settings.dart';
import '../services/auth_service.dart';

class AppLockRepository {
  final AuthService _authService;

  AppLockRepository({required AuthService authService})
    : _authService = authService;

  Future<AppLockSettings> getSettings() async {
    final isBiometricAvailable = await _authService.isBiometricAvailable();
    final hasPin = await _authService.hasPin();

    if (!hasPin) {
      return const AppLockSettings(
        isEnabled: false,
        authMethod: AuthMethod.pin,
      );
    }

    return AppLockSettings(
      isEnabled: true,
      authMethod: isBiometricAvailable ? AuthMethod.biometrics : AuthMethod.pin,
    );
  }

  Future<void> enableLock(AuthMethod method, {String? pin}) async {
    if (method == AuthMethod.pin && pin != null) {
      await _authService.savePin(pin);
    }
  }

  Future<void> disableLock() async {
    await _authService.clearPin();
  }

  Future<bool> verifyAuth(String? pin) async {
    if (pin != null && pin.isNotEmpty) {
      return await _authService.verifyPin(pin);
    }
    return await _authService.authenticateWithBiometrics();
  }

  Future<bool> isBiometricAvailable() async {
    return await _authService.isBiometricAvailable();
  }

  Future<bool> hasPin() async {
    return await _authService.hasPin();
  }
}
