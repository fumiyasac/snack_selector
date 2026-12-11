import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:uuid/uuid.dart';
import '../repositories/snack_recipe_repository.dart';

// SharedPreferences Provider
// main()で SharedPreferences.getInstance() を await してから
// ProviderScope(overrides: ...) で上書き注入する前提。
final sharedPreferencesProvider = Provider<SharedPreferences>((ref) {
  throw UnimplementedError(
    'sharedPreferencesProvider は main() で override 必須です',
  );
});

// Repository Provider
final snackRecipeRepositoryProvider = Provider<SnackRecipeRepository>((ref) {
  return SnackRecipeRepository();
});

// User ID の永続化キー
const String userIdPreferenceKey = 'user_id';

// User ID Provider
// 初回起動時はUUIDを生成してSharedPreferencesに保存し、2回目以降は読み込んで返す。
final userIdProvider = Provider<String>((ref) {
  final prefs = ref.read(sharedPreferencesProvider);
  final existing = prefs.getString(userIdPreferenceKey);
  if (existing != null && existing.isNotEmpty) {
    return existing;
  }
  final generated = const Uuid().v4();
  prefs.setString(userIdPreferenceKey, generated);
  return generated;
});
