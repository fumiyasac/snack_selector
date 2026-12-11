import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mockito/annotations.dart';
import 'package:mockito/mockito.dart';
import 'package:snack_selector_mobile/models/snack_recipe.dart';
import 'package:snack_selector_mobile/providers/providers.dart';
import 'package:snack_selector_mobile/repositories/snack_recipe_repository.dart';
import 'package:snack_selector_mobile/viewmodels/favorites_viewmodel.dart';

import '_fixtures.dart';
import 'favorites_viewmodel_test.mocks.dart';

@GenerateMocks([SnackRecipeRepository])
void main() {
  late MockSnackRecipeRepository repo;

  setUp(() {
    repo = MockSnackRecipeRepository();
  });

  ProviderContainer makeContainer() {
    return ProviderContainer(
      overrides: [
        snackRecipeRepositoryProvider.overrideWithValue(repo),
        userIdProvider.overrideWithValue('test-user-id'),
      ],
    );
  }

  test('初期ロード成功: favoritesが入ること', () async {
    when(repo.getFavorites('test-user-id'))
        .thenAnswer((_) async => [fixtureRecipe(id: 1), fixtureRecipe(id: 2)]);

    final container = makeContainer();
    addTearDown(container.dispose);

    container.read(favoritesViewModelProvider);
    await pumpEventQueue();

    final state = container.read(favoritesViewModelProvider);
    expect(state.isLoading, isFalse);
    expect(state.favorites, hasLength(2));
    expect(state.error, isNull);
  });

  test('初期ロード失敗: errorがセットされること', () async {
    when(repo.getFavorites(any))
        .thenAnswer((_) async => throw Exception('load failed'));

    final container = makeContainer();
    addTearDown(container.dispose);

    container.read(favoritesViewModelProvider);
    await pumpEventQueue();

    final state = container.read(favoritesViewModelProvider);
    expect(state.isLoading, isFalse);
    expect(state.error, contains('load failed'));
    expect(state.favorites, isEmpty);
  });

  test('refresh: isLoading=trueに戻ったあと再取得されること', () async {
    final first = [fixtureRecipe(id: 1)];
    final second = [fixtureRecipe(id: 1), fixtureRecipe(id: 2)];
    var calls = 0;
    when(repo.getFavorites(any)).thenAnswer((_) async {
      calls++;
      return calls == 1 ? first : second;
    });

    final container = makeContainer();
    addTearDown(container.dispose);

    final vm = container.read(favoritesViewModelProvider.notifier);
    await pumpEventQueue();

    await vm.refresh();

    final state = container.read(favoritesViewModelProvider);
    expect(state.favorites, hasLength(2));
  });

  // ignore: unused_element
  void _unused() => SnackRecipe;
}
