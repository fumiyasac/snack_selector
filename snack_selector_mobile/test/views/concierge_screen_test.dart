import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mockito/mockito.dart';
import 'package:snack_selector_mobile/models/concierge_response.dart';
import 'package:snack_selector_mobile/providers/providers.dart';
import 'package:snack_selector_mobile/repositories/snack_recipe_repository.dart';
import 'package:snack_selector_mobile/views/concierge_screen.dart';

import '../viewmodels/_fixtures.dart';
import '../viewmodels/concierge_viewmodel_test.mocks.dart';

Widget _wrap(MockSnackRecipeRepository repo) {
  return ProviderScope(
    overrides: [
      snackRecipeRepositoryProvider.overrideWithValue(repo),
      userIdProvider.overrideWithValue('u1'),
    ],
    child: const MaterialApp(home: ConciergeScreen()),
  );
}

void main() {
  late MockSnackRecipeRepository repo;

  setUp(() {
    repo = MockSnackRecipeRepository();
  });

  testWidgets('初期状態: ガイド文言と入力欄が表示されていること', (tester) async {
    await tester.pumpWidget(_wrap(repo));
    await tester.pump();

    expect(find.text('AIに相談'), findsOneWidget);
    expect(find.text('相談する'), findsOneWidget);
    expect(find.textContaining('要望を入力'), findsOneWidget);
  });

  testWidgets('データあり: 提案理由が表示されること', (tester) async {
    when(repo.askConcierge(userId: anyNamed('userId'), query: anyNamed('query')))
        .thenAnswer((_) async => ConciergeResponse(
              items: [
                ConciergeItem(recipe: fixtureRecipe(id: 1, name: 'テスト'), reason: 'ぴったり理由'),
              ],
              message: 'おすすめ',
            ));

    await tester.pumpWidget(_wrap(repo));
    await tester.pump();

    await tester.enterText(find.byType(TextField), '10分');
    await tester.pump();
    await tester.tap(find.byType(ElevatedButton));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 200));

    expect(find.text('おすすめ'), findsOneWidget);
    expect(find.textContaining('ぴったり理由'), findsOneWidget);
  });

  testWidgets('503エラー: not configuredメッセージを出す', (tester) async {
    when(repo.askConcierge(userId: anyNamed('userId'), query: anyNamed('query')))
        .thenAnswer((_) async =>
            throw ConciergeApiException(statusCode: 503, message: 'x'));

    await tester.pumpWidget(_wrap(repo));
    await tester.pump();

    await tester.enterText(find.byType(TextField), 'q');
    await tester.pump();
    await tester.tap(find.byType(ElevatedButton));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 200));

    expect(find.textContaining('AI機能はまだ利用できません'), findsOneWidget);
  });

  testWidgets('429エラー: 時間をおくメッセージ', (tester) async {
    when(repo.askConcierge(userId: anyNamed('userId'), query: anyNamed('query')))
        .thenAnswer((_) async =>
            throw ConciergeApiException(statusCode: 429, message: 'x'));

    await tester.pumpWidget(_wrap(repo));
    await tester.pump();
    await tester.enterText(find.byType(TextField), 'q');
    await tester.pump();
    await tester.tap(find.byType(ElevatedButton));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 200));

    expect(find.textContaining('少し時間をおいて'), findsOneWidget);
  });
}
