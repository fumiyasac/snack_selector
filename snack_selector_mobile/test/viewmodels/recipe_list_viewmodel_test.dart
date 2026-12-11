import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mockito/annotations.dart';
import 'package:mockito/mockito.dart';
import 'package:snack_selector_mobile/models/pagination.dart';
import 'package:snack_selector_mobile/models/recipes_response.dart';
import 'package:snack_selector_mobile/providers/providers.dart';
import 'package:snack_selector_mobile/repositories/snack_recipe_repository.dart';
import 'package:snack_selector_mobile/viewmodels/recipe_list_viewmodel.dart';

import '_fixtures.dart';
import 'recipe_list_viewmodel_test.mocks.dart';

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

  group('RecipeListViewModel 初期ロード', () {
    test('成功時: recipesとpaginationが入ること', () async {
      when(repo.getRecipes(
        page: anyNamed('page'),
        limit: anyNamed('limit'),
        category: anyNamed('category'),
        difficulty: anyNamed('difficulty'),
      )).thenAnswer((_) async => RecipesResponse(
            recipes: [fixtureRecipe(id: 1)],
            pagination: fixturePagination(hasMore: true),
          ));

      final container = makeContainer();
      addTearDown(container.dispose);

      container.read(recipeListViewModelProvider);
      await pumpEventQueue();

      final state = container.read(recipeListViewModelProvider);
      expect(state.isLoading, isFalse);
      expect(state.recipes, hasLength(1));
      expect(state.pagination?.hasMore, isTrue);
    });

    test('失敗時: errorがセットされること', () async {
      when(repo.getRecipes(
        page: anyNamed('page'),
        limit: anyNamed('limit'),
        category: anyNamed('category'),
        difficulty: anyNamed('difficulty'),
      )).thenAnswer((_) async => throw Exception('network error'));

      final container = makeContainer();
      addTearDown(container.dispose);

      container.read(recipeListViewModelProvider);
      await pumpEventQueue();

      final state = container.read(recipeListViewModelProvider);
      expect(state.isLoading, isFalse);
      expect(state.error, contains('network error'));
    });
  });

  group('RecipeListViewModel loadMore', () {
    test('次ページを取得してrecipesに連結すること', () async {
      when(repo.getRecipes(
        page: 1,
        limit: anyNamed('limit'),
        category: anyNamed('category'),
        difficulty: anyNamed('difficulty'),
      )).thenAnswer((_) async => RecipesResponse(
            recipes: [fixtureRecipe(id: 1)],
            pagination: Pagination(
              page: 1,
              limit: 10,
              total: 2,
              totalPages: 2,
              hasMore: true,
            ),
          ));
      when(repo.getRecipes(
        page: 2,
        limit: anyNamed('limit'),
        category: anyNamed('category'),
        difficulty: anyNamed('difficulty'),
      )).thenAnswer((_) async => RecipesResponse(
            recipes: [fixtureRecipe(id: 2)],
            pagination: fixturePagination(page: 2, hasMore: false),
          ));

      final container = makeContainer();
      addTearDown(container.dispose);

      final vm = container.read(recipeListViewModelProvider.notifier);
      await pumpEventQueue();

      await vm.loadMore();

      final state = container.read(recipeListViewModelProvider);
      expect(state.recipes.map((r) => r.id), [1, 2]);
      expect(state.pagination?.page, 2);
    });

    // TODO(phase1): 初期ロードでcategory/difficultyを使っても
    // loadMore時に引数なしで呼ばれるとフィルタが引き継がれない。
    // 現状はViewModel自身がフィルタ状態を保持していないため、
    // Viewから渡さないとpage=2でフィルタ無しのリクエストが飛ぶ。
    test('loadMoreに引数を渡さないとcategory/difficultyが欠落すること（既知の不具合）',
        () async {
      when(repo.getRecipes(
        page: 1,
        limit: anyNamed('limit'),
        category: anyNamed('category'),
        difficulty: anyNamed('difficulty'),
      )).thenAnswer((_) async => RecipesResponse(
            recipes: [fixtureRecipe(id: 1)],
            pagination: Pagination(
              page: 1,
              limit: 10,
              total: 2,
              totalPages: 2,
              hasMore: true,
            ),
          ));
      when(repo.getRecipes(
        page: 2,
        limit: anyNamed('limit'),
        category: anyNamed('category'),
        difficulty: anyNamed('difficulty'),
      )).thenAnswer((_) async => RecipesResponse(
            recipes: [fixtureRecipe(id: 2)],
            pagination: fixturePagination(page: 2, hasMore: false),
          ));

      final container = makeContainer();
      addTearDown(container.dispose);

      final vm = container.read(recipeListViewModelProvider.notifier);
      await vm.loadRecipes(category: 'sweet', difficulty: 'easy');
      await pumpEventQueue();

      await vm.loadMore();

      verify(repo.getRecipes(
        page: 2,
        limit: anyNamed('limit'),
        category: null,
        difficulty: null,
      )).called(1);
    });
  });
}
