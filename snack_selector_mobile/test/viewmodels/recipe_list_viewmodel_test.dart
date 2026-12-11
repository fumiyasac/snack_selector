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

    test('loadRecipesで指定したcategory/difficultyがloadMoreにも引き継がれること',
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
      // 初回ビルドでの初期ロードが完了するのを待つ
      await pumpEventQueue();
      await vm.loadRecipes(category: 'sweet', difficulty: 'easy');
      await pumpEventQueue();

      await vm.loadMore();

      verify(repo.getRecipes(
        page: 2,
        limit: anyNamed('limit'),
        category: 'sweet',
        difficulty: 'easy',
      )).called(1);
    });

    test('refreshでも保存されているフィルタ条件が引き継がれること', () async {
      when(repo.getRecipes(
        page: anyNamed('page'),
        limit: anyNamed('limit'),
        category: anyNamed('category'),
        difficulty: anyNamed('difficulty'),
      )).thenAnswer((_) async => RecipesResponse(
            recipes: [fixtureRecipe(id: 1)],
            pagination: fixturePagination(hasMore: false),
          ));

      final container = makeContainer();
      addTearDown(container.dispose);

      final vm = container.read(recipeListViewModelProvider.notifier);
      await pumpEventQueue();
      await vm.loadRecipes(category: 'savory');
      await pumpEventQueue();

      clearInteractions(repo);
      // 再取得後のレスポンスを設定し直す
      when(repo.getRecipes(
        page: anyNamed('page'),
        limit: anyNamed('limit'),
        category: anyNamed('category'),
        difficulty: anyNamed('difficulty'),
      )).thenAnswer((_) async => RecipesResponse(
            recipes: [fixtureRecipe(id: 2)],
            pagination: fixturePagination(hasMore: false),
          ));

      await vm.refresh();

      verify(repo.getRecipes(
        page: 1,
        limit: anyNamed('limit'),
        category: 'savory',
        difficulty: null,
      )).called(1);
    });

    test('loadRecipesでフィルタをnullに戻せること', () async {
      when(repo.getRecipes(
        page: anyNamed('page'),
        limit: anyNamed('limit'),
        category: anyNamed('category'),
        difficulty: anyNamed('difficulty'),
      )).thenAnswer((_) async => RecipesResponse(
            recipes: [fixtureRecipe(id: 1)],
            pagination: fixturePagination(hasMore: false),
          ));

      final container = makeContainer();
      addTearDown(container.dispose);

      final vm = container.read(recipeListViewModelProvider.notifier);
      await pumpEventQueue();
      await vm.loadRecipes(category: 'sweet');
      await pumpEventQueue();

      // 2回目: 明示的にnullを渡してフィルタ解除
      await vm.loadRecipes();
      await pumpEventQueue();

      final state = container.read(recipeListViewModelProvider);
      expect(state.category, isNull);
      expect(state.difficulty, isNull);
    });
  });
}
