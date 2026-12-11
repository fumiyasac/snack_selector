import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mockito/mockito.dart';
import 'package:snack_selector_mobile/models/snack_recipe.dart';
import 'package:snack_selector_mobile/providers/providers.dart';
import 'package:snack_selector_mobile/views/favorites_screen.dart';

import '../viewmodels/_fixtures.dart';
import '../viewmodels/favorites_viewmodel_test.mocks.dart';

Widget _wrap(MockSnackRecipeRepository repo) {
  return ProviderScope(
    overrides: [
      snackRecipeRepositoryProvider.overrideWithValue(repo),
      userIdProvider.overrideWithValue('test-user-id'),
    ],
    child: const MaterialApp(home: FavoritesScreen()),
  );
}

void main() {
  late MockSnackRecipeRepository repo;

  setUp(() {
    repo = MockSnackRecipeRepository();
  });

  testWidgets('ローディング: CircularProgressIndicatorが表示されること',
      (tester) async {
    final completer = Completer<List<SnackRecipe>>();
    when(repo.getFavorites(any)).thenAnswer((_) => completer.future);

    await tester.pumpWidget(_wrap(repo));
    await tester.pump();

    expect(find.byType(CircularProgressIndicator), findsOneWidget);

    // 後片付け: Futureを完了させて保留タイマーを解消する
    completer.complete(<SnackRecipe>[]);
    await tester.pumpAndSettle(const Duration(milliseconds: 100));
  });

  testWidgets('エラー: エラー文言と再読み込みボタンが表示されること', (tester) async {
    when(repo.getFavorites(any))
        .thenAnswer((_) async => throw Exception('fail'));

    await tester.pumpWidget(_wrap(repo));
    // フレームをいくつかポンプしてビルドを進める
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 10));

    expect(find.text('エラーが発生しました'), findsOneWidget);
    expect(find.text('再読み込み'), findsOneWidget);
  });

  testWidgets('データあり: レシピ名が表示されること', (tester) async {
    when(repo.getFavorites(any)).thenAnswer((_) async => [
          fixtureRecipe(id: 1, name: 'テストクッキー'),
        ]);

    await tester.pumpWidget(_wrap(repo));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 10));

    expect(find.text('テストクッキー'), findsAtLeastNWidgets(1));
  });
}
