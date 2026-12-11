import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mockito/mockito.dart';
import 'package:snack_selector_mobile/models/recipes_response.dart';
import 'package:snack_selector_mobile/providers/providers.dart';
import 'package:snack_selector_mobile/views/recipe_list_screen.dart';

import '../viewmodels/_fixtures.dart';
import '../viewmodels/recipe_list_viewmodel_test.mocks.dart';

Widget _wrap(MockSnackRecipeRepository repo) {
  return ProviderScope(
    overrides: [
      snackRecipeRepositoryProvider.overrideWithValue(repo),
      userIdProvider.overrideWithValue('test-user-id'),
    ],
    child: const MaterialApp(home: RecipeListScreen()),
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

    expect(find.byType(CircularProgressIndicator), findsWidgets);

    completer.complete(RecipesResponse(
      recipes: [fixtureRecipe(id: 1)],
      pagination: fixturePagination(hasMore: false),
    ));
    // CachedNetworkImageが止まらないためpumpAndSettleは使わずに数フレームだけ回す
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 50));
  });

  testWidgets('エラー: エラー文言が表示されること', (tester) async {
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
  });

  testWidgets('データあり: レシピ名が表示されること', (tester) async {
    when(repo.getRecipes(
      page: anyNamed('page'),
      limit: anyNamed('limit'),
      category: anyNamed('category'),
      difficulty: anyNamed('difficulty'),
    )).thenAnswer((_) async => RecipesResponse(
          recipes: [fixtureRecipe(id: 1, name: 'リスト項目')],
          pagination: fixturePagination(hasMore: false),
        ));

    await tester.pumpWidget(_wrap(repo));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 10));

    expect(find.text('リスト項目'), findsAtLeastNWidgets(1));
  });
}
