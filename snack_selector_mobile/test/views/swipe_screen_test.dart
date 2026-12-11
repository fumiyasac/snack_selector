import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mockito/mockito.dart';
import 'package:snack_selector_mobile/models/recipes_response.dart';
import 'package:snack_selector_mobile/providers/providers.dart';
import 'package:snack_selector_mobile/viewmodels/swipe_viewmodel.dart';
import 'package:snack_selector_mobile/views/swipe_screen.dart';

import '../viewmodels/_fixtures.dart';
import '../viewmodels/swipe_viewmodel_test.mocks.dart';

Widget _wrap(MockSnackRecipeRepository repo) {
  return ProviderScope(
    overrides: [
      snackRecipeRepositoryProvider.overrideWithValue(repo),
      userIdProvider.overrideWithValue('test-user-id'),
    ],
    child: const MaterialApp(home: SwipeScreen()),
  );
}

void main() {
  late MockSnackRecipeRepository repo;

  setUp(() {
    repo = MockSnackRecipeRepository();
  });

  testWidgets('ローディング: CircularProgressIndicatorが表示されること',
      (tester) async {
    final completer = Completer<RecipesResponse>();
    when(repo.getRecipes(
      page: anyNamed('page'),
      limit: anyNamed('limit'),
      category: anyNamed('category'),
      difficulty: anyNamed('difficulty'),
    )).thenAnswer((_) => completer.future);

    await tester.pumpWidget(_wrap(repo));
    await tester.pump();

    expect(find.byType(CircularProgressIndicator), findsOneWidget);

    completer.complete(RecipesResponse(
      recipes: [
        fixtureRecipe(id: 1),
        fixtureRecipe(id: 2),
        fixtureRecipe(id: 3),
      ],
      pagination: fixturePagination(hasMore: false),
    ));
    // CardSwiper配下の画像ロード等でpumpAndSettleが止まらないため数フレームだけ回す
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 50));
  });

  testWidgets('エラー: エラー文言と再読み込みボタンが表示されること', (tester) async {
    when(repo.getRecipes(
      page: anyNamed('page'),
      limit: anyNamed('limit'),
      category: anyNamed('category'),
      difficulty: anyNamed('difficulty'),
    )).thenAnswer((_) async => throw Exception('boom'));

    await tester.pumpWidget(_wrap(repo));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 10));

    expect(find.text('エラーが発生しました'), findsOneWidget);
    expect(find.text('再読み込み'), findsOneWidget);
  });

  testWidgets('データあり: AppBarタイトルが表示されること', (tester) async {
    when(repo.getRecipes(
      page: anyNamed('page'),
      limit: anyNamed('limit'),
      category: anyNamed('category'),
      difficulty: anyNamed('difficulty'),
    )).thenAnswer((_) async => RecipesResponse(
          recipes: [
            fixtureRecipe(id: 1, name: 'テストレシピ'),
            fixtureRecipe(id: 2),
            fixtureRecipe(id: 3),
          ],
          pagination: fixturePagination(hasMore: false),
        ));

    await tester.pumpWidget(_wrap(repo));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 10));

    expect(find.text('今日のおやつを選ぼう!'), findsOneWidget);
  });

  testWidgets('swipeSaveErrorが入るとSnackBarが出てクリアされること', (tester) async {
    when(repo.getRecipes(
      page: anyNamed('page'),
      limit: anyNamed('limit'),
      category: anyNamed('category'),
      difficulty: anyNamed('difficulty'),
    )).thenAnswer((_) async => RecipesResponse(
          recipes: [
            fixtureRecipe(id: 1),
            fixtureRecipe(id: 2),
            fixtureRecipe(id: 3),
          ],
          pagination: fixturePagination(hasMore: false),
        ));
    when(repo.saveSwipe(
      recipeId: anyNamed('recipeId'),
      userId: anyNamed('userId'),
      liked: anyNamed('liked'),
    )).thenAnswer((_) async => throw Exception('net-fail'));

    final container = ProviderContainer(overrides: [
      snackRecipeRepositoryProvider.overrideWithValue(repo),
      userIdProvider.overrideWithValue('test-user-id'),
    ]);
    addTearDown(container.dispose);

    await tester.pumpWidget(UncontrolledProviderScope(
      container: container,
      child: const MaterialApp(home: SwipeScreen()),
    ));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 10));

    // ViewModel経由で直接スワイプ発火 (CardSwiperをtapで操作するより安定)
    await container.read(swipeViewModelProvider.notifier).onSwipeLeft(1);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 10));

    expect(find.textContaining('スワイプの保存に失敗しました'), findsOneWidget);
    // listenerがクリアを呼ぶのでViewModel側はnullに戻っている
    expect(
      container.read(swipeViewModelProvider).swipeSaveError,
      isNull,
    );
  });
}
