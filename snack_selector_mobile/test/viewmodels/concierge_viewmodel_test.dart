import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mockito/annotations.dart';
import 'package:mockito/mockito.dart';
import 'package:snack_selector_mobile/models/concierge_response.dart';
import 'package:snack_selector_mobile/providers/providers.dart';
import 'package:snack_selector_mobile/repositories/snack_recipe_repository.dart';
import 'package:snack_selector_mobile/viewmodels/concierge_viewmodel.dart';

import '_fixtures.dart';
import 'concierge_viewmodel_test.mocks.dart';

@GenerateMocks([SnackRecipeRepository])
void main() {
  late MockSnackRecipeRepository repo;

  setUp(() {
    repo = MockSnackRecipeRepository();
  });

  ProviderContainer makeContainer() {
    return ProviderContainer(overrides: [
      snackRecipeRepositoryProvider.overrideWithValue(repo),
      userIdProvider.overrideWithValue('u1'),
    ]);
  }

  test('成功時: responseが入りisLoadingがfalseになること', () async {
    when(repo.askConcierge(userId: anyNamed('userId'), query: anyNamed('query')))
        .thenAnswer((_) async => ConciergeResponse(
              items: [ConciergeItem(recipe: fixtureRecipe(id: 1), reason: 'r')],
              message: 'm',
            ));

    final container = makeContainer();
    addTearDown(container.dispose);
    final vm = container.read(conciergeViewModelProvider.notifier);

    await vm.ask('10分でできる');

    final state = container.read(conciergeViewModelProvider);
    expect(state.isLoading, isFalse);
    expect(state.response?.items, hasLength(1));
    expect(state.errorKind, isNull);
  });

  test('0件: itemsが空でもresponseに入ること', () async {
    when(repo.askConcierge(userId: anyNamed('userId'), query: anyNamed('query')))
        .thenAnswer((_) async => ConciergeResponse(items: [], message: 'なし'));

    final container = makeContainer();
    addTearDown(container.dispose);

    await container.read(conciergeViewModelProvider.notifier).ask('ラーメン');

    final state = container.read(conciergeViewModelProvider);
    expect(state.response?.items, isEmpty);
    expect(state.response?.message, 'なし');
  });

  test('503: errorKind=notConfigured', () async {
    when(repo.askConcierge(userId: anyNamed('userId'), query: anyNamed('query')))
        .thenAnswer((_) async =>
            throw ConciergeApiException(statusCode: 503, message: 'x'));

    final container = makeContainer();
    addTearDown(container.dispose);

    await container.read(conciergeViewModelProvider.notifier).ask('q');
    expect(
      container.read(conciergeViewModelProvider).errorKind,
      ConciergeErrorKind.notConfigured,
    );
  });

  test('502: errorKind=unavailable', () async {
    when(repo.askConcierge(userId: anyNamed('userId'), query: anyNamed('query')))
        .thenAnswer((_) async =>
            throw ConciergeApiException(statusCode: 502, message: 'x'));

    final container = makeContainer();
    addTearDown(container.dispose);

    await container.read(conciergeViewModelProvider.notifier).ask('q');
    expect(
      container.read(conciergeViewModelProvider).errorKind,
      ConciergeErrorKind.unavailable,
    );
  });

  test('429: errorKind=rateLimited', () async {
    when(repo.askConcierge(userId: anyNamed('userId'), query: anyNamed('query')))
        .thenAnswer((_) async =>
            throw ConciergeApiException(statusCode: 429, message: 'x'));

    final container = makeContainer();
    addTearDown(container.dispose);

    await container.read(conciergeViewModelProvider.notifier).ask('q');
    expect(
      container.read(conciergeViewModelProvider).errorKind,
      ConciergeErrorKind.rateLimited,
    );
  });

  test('その他: errorKind=unknown', () async {
    when(repo.askConcierge(userId: anyNamed('userId'), query: anyNamed('query')))
        .thenAnswer((_) async =>
            throw ConciergeApiException(statusCode: 500, message: 'x'));

    final container = makeContainer();
    addTearDown(container.dispose);

    await container.read(conciergeViewModelProvider.notifier).ask('q');
    expect(
      container.read(conciergeViewModelProvider).errorKind,
      ConciergeErrorKind.unknown,
    );
  });

  test('二重送信: isLoading中の再ask呼び出しは無視されること', () async {
    var callCount = 0;
    when(repo.askConcierge(userId: anyNamed('userId'), query: anyNamed('query')))
        .thenAnswer((_) async {
      callCount++;
      await Future<void>.delayed(const Duration(milliseconds: 50));
      return ConciergeResponse(items: [], message: '');
    });

    final container = makeContainer();
    addTearDown(container.dispose);
    final vm = container.read(conciergeViewModelProvider.notifier);

    final first = vm.ask('q1');
    // 二重呼び出し
    await vm.ask('q2');
    await first;

    expect(callCount, 1);
  });

  test('空白のみのqueryは呼び出さない', () async {
    final container = makeContainer();
    addTearDown(container.dispose);
    await container.read(conciergeViewModelProvider.notifier).ask('   ');
    verifyNever(
      repo.askConcierge(userId: anyNamed('userId'), query: anyNamed('query')),
    );
  });
}
