import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mockito/annotations.dart';
import 'package:mockito/mockito.dart';
import 'package:snack_selector_mobile/models/pagination.dart';
import 'package:snack_selector_mobile/models/recipes_response.dart';
import 'package:snack_selector_mobile/models/snack_recipe.dart';
import 'package:snack_selector_mobile/providers/providers.dart';
import 'package:snack_selector_mobile/repositories/snack_recipe_repository.dart';
import 'package:snack_selector_mobile/viewmodels/swipe_viewmodel.dart';

import '_fixtures.dart';
import 'swipe_viewmodel_test.mocks.dart';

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

  group('SwipeViewModel 初期ロード', () {
    test('成功時: recipesとpaginationが入り、isLoadingがfalseになること', () async {
      final response = RecipesResponse(
        recipes: [fixtureRecipe(id: 1), fixtureRecipe(id: 2)],
        pagination: fixturePagination(hasMore: false),
      );
      when(repo.getRecipes(
        page: anyNamed('page'),
        limit: anyNamed('limit'),
        category: anyNamed('category'),
        difficulty: anyNamed('difficulty'),
      )).thenAnswer((_) async => response);

      final container = makeContainer();
      addTearDown(container.dispose);

      container.read(swipeViewModelProvider);
      await pumpEventQueue();

      final state = container.read(swipeViewModelProvider);
      expect(state.isLoading, isFalse);
      expect(state.recipes, hasLength(2));
      expect(state.currentIndex, 0);
      expect(state.error, isNull);
    });

    test('失敗時: errorがセットされisLoadingがfalseになること', () async {
      when(repo.getRecipes(
        page: anyNamed('page'),
        limit: anyNamed('limit'),
        category: anyNamed('category'),
        difficulty: anyNamed('difficulty'),
      )).thenAnswer((_) async => throw Exception('boom'));

      final container = makeContainer();
      addTearDown(container.dispose);

      container.read(swipeViewModelProvider);
      await pumpEventQueue();

      final state = container.read(swipeViewModelProvider);
      expect(state.isLoading, isFalse);
      expect(state.error, contains('boom'));
      expect(state.recipes, isEmpty);
    });
  });

  group('SwipeViewModel 右スワイプ', () {
    test('保存成功時: likedRecipeIdsに追加されcurrentIndexが前進すること', () async {
      final response = RecipesResponse(
        recipes: [fixtureRecipe(id: 10), fixtureRecipe(id: 11)],
        pagination: fixturePagination(hasMore: false),
      );
      when(repo.getRecipes(
        page: anyNamed('page'),
        limit: anyNamed('limit'),
        category: anyNamed('category'),
        difficulty: anyNamed('difficulty'),
      )).thenAnswer((_) async => response);
      when(repo.saveSwipe(
        recipeId: anyNamed('recipeId'),
        userId: anyNamed('userId'),
        liked: anyNamed('liked'),
      )).thenAnswer((_) async {});
      when(repo.getFavorites(any)).thenAnswer((_) async => <SnackRecipe>[]);

      final container = makeContainer();
      addTearDown(container.dispose);

      final vm = container.read(swipeViewModelProvider.notifier);
      await pumpEventQueue();

      await vm.onSwipeRight(10);

      final state = container.read(swipeViewModelProvider);
      expect(state.likedRecipeIds, [10]);
      expect(state.currentIndex, 1);
      verify(repo.saveSwipe(recipeId: 10, userId: 'test-user-id', liked: true))
          .called(1);
    });

    test('保存失敗時: currentIndexは進み、likedRecipeIdsには追加されず、swipeSaveErrorがセットされること',
        () async {
      final response = RecipesResponse(
        recipes: [fixtureRecipe(id: 10), fixtureRecipe(id: 11)],
        pagination: fixturePagination(hasMore: false),
      );
      when(repo.getRecipes(
        page: anyNamed('page'),
        limit: anyNamed('limit'),
        category: anyNamed('category'),
        difficulty: anyNamed('difficulty'),
      )).thenAnswer((_) async => response);
      when(repo.saveSwipe(
        recipeId: anyNamed('recipeId'),
        userId: anyNamed('userId'),
        liked: anyNamed('liked'),
      )).thenAnswer((_) async => throw Exception('save-failed'));

      final container = makeContainer();
      addTearDown(container.dispose);

      final vm = container.read(swipeViewModelProvider.notifier);
      await pumpEventQueue();

      await vm.onSwipeRight(10);

      final state = container.read(swipeViewModelProvider);
      expect(state.currentIndex, 1);
      expect(state.likedRecipeIds, isEmpty);
      expect(state.error, isNull);
      expect(state.swipeSaveError, contains('save-failed'));
    });

    test('clearSwipeSaveError: swipeSaveErrorをnullに戻すこと', () async {
      when(repo.getRecipes(
        page: anyNamed('page'),
        limit: anyNamed('limit'),
        category: anyNamed('category'),
        difficulty: anyNamed('difficulty'),
      )).thenAnswer((_) async => RecipesResponse(
            recipes: [fixtureRecipe(id: 10)],
            pagination: fixturePagination(hasMore: false),
          ));
      when(repo.saveSwipe(
        recipeId: anyNamed('recipeId'),
        userId: anyNamed('userId'),
        liked: anyNamed('liked'),
      )).thenAnswer((_) async => throw Exception('save-failed'));

      final container = makeContainer();
      addTearDown(container.dispose);

      final vm = container.read(swipeViewModelProvider.notifier);
      await pumpEventQueue();
      await vm.onSwipeRight(10);

      expect(container.read(swipeViewModelProvider).swipeSaveError, isNotNull);
      vm.clearSwipeSaveError();
      expect(container.read(swipeViewModelProvider).swipeSaveError, isNull);
    });
  });

  group('SwipeViewModel 左スワイプ', () {
    test('保存失敗時: currentIndexは進みswipeSaveErrorがセットされること',
        () async {
      when(repo.getRecipes(
        page: anyNamed('page'),
        limit: anyNamed('limit'),
        category: anyNamed('category'),
        difficulty: anyNamed('difficulty'),
      )).thenAnswer((_) async => RecipesResponse(
            recipes: [fixtureRecipe(id: 10), fixtureRecipe(id: 11)],
            pagination: fixturePagination(hasMore: false),
          ));
      when(repo.saveSwipe(
        recipeId: anyNamed('recipeId'),
        userId: anyNamed('userId'),
        liked: anyNamed('liked'),
      )).thenAnswer((_) async => throw Exception('left-fail'));

      final container = makeContainer();
      addTearDown(container.dispose);

      final vm = container.read(swipeViewModelProvider.notifier);
      await pumpEventQueue();

      await vm.onSwipeLeft(10);

      final state = container.read(swipeViewModelProvider);
      expect(state.currentIndex, 1);
      expect(state.error, isNull);
      expect(state.swipeSaveError, contains('left-fail'));
    });
  });

  group('SwipeViewModel ページング', () {
    test('残り3枚以下になった時点で次ページを自動ロードすること', () async {
      // 初回: 4件、hasMore=true
      final page1 = RecipesResponse(
        recipes: [
          fixtureRecipe(id: 1),
          fixtureRecipe(id: 2),
          fixtureRecipe(id: 3),
          fixtureRecipe(id: 4),
        ],
        pagination: Pagination(
          page: 1,
          limit: 10,
          total: 8,
          totalPages: 2,
          hasMore: true,
        ),
      );
      final page2 = RecipesResponse(
        recipes: [fixtureRecipe(id: 5), fixtureRecipe(id: 6)],
        pagination: fixturePagination(page: 2, hasMore: false),
      );
      when(repo.getRecipes(
        page: 1,
        limit: anyNamed('limit'),
        category: anyNamed('category'),
        difficulty: anyNamed('difficulty'),
      )).thenAnswer((_) async => page1);
      when(repo.getRecipes(
        page: 2,
        limit: anyNamed('limit'),
        category: anyNamed('category'),
        difficulty: anyNamed('difficulty'),
      )).thenAnswer((_) async => page2);
      when(repo.saveSwipe(
        recipeId: anyNamed('recipeId'),
        userId: anyNamed('userId'),
        liked: anyNamed('liked'),
      )).thenAnswer((_) async {});

      final container = makeContainer();
      addTearDown(container.dispose);

      final vm = container.read(swipeViewModelProvider.notifier);
      await pumpEventQueue();

      // 1件スワイプするとcurrentIndex=1、残り3枚なので自動ロードが走る
      await vm.onSwipeLeft(1);
      await pumpEventQueue();

      final state = container.read(swipeViewModelProvider);
      expect(state.recipes, hasLength(6));
      expect(state.pagination?.page, 2);
      verify(repo.getRecipes(
        page: 2,
        limit: anyNamed('limit'),
        category: anyNamed('category'),
        difficulty: anyNamed('difficulty'),
      )).called(1);
    });
  });
}