import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:snack_selector_mobile/providers/providers.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  Future<ProviderContainer> makeContainer() async {
    final prefs = await SharedPreferences.getInstance();
    return ProviderContainer(overrides: [
      sharedPreferencesProvider.overrideWithValue(prefs),
    ]);
  }

  test('保存済みのuserIdがあればそれを返すこと', () async {
    SharedPreferences.setMockInitialValues(<String, Object>{
      userIdPreferenceKey: 'saved-user-id',
    });

    final container = await makeContainer();
    addTearDown(container.dispose);

    final userId = container.read(userIdProvider);
    expect(userId, 'saved-user-id');
  });

  test('保存済みが無ければ新規生成しSharedPreferencesに保存すること', () async {
    SharedPreferences.setMockInitialValues(<String, Object>{});

    final container = await makeContainer();
    addTearDown(container.dispose);

    final userId = container.read(userIdProvider);
    expect(userId, isNotEmpty);

    final prefs = await SharedPreferences.getInstance();
    expect(prefs.getString(userIdPreferenceKey), userId);
  });

  test('空文字が保存されていた場合は新規生成すること', () async {
    SharedPreferences.setMockInitialValues(<String, Object>{
      userIdPreferenceKey: '',
    });

    final container = await makeContainer();
    addTearDown(container.dispose);

    final userId = container.read(userIdProvider);
    expect(userId, isNotEmpty);

    final prefs = await SharedPreferences.getInstance();
    expect(prefs.getString(userIdPreferenceKey), userId);
  });
}
