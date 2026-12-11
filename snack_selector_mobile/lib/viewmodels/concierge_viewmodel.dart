import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../models/concierge_response.dart';
import '../providers/providers.dart';
import '../repositories/snack_recipe_repository.dart';

class ConciergeState {
  final bool isLoading;
  // 直近の応答。初期状態や再入力でクリア。
  final ConciergeResponse? response;
  // エラーカテゴリ。View側でメッセージを選ぶ。
  final ConciergeErrorKind? errorKind;

  ConciergeState({
    this.isLoading = false,
    this.response,
    this.errorKind,
  });

  ConciergeState copyWith({
    bool? isLoading,
    ConciergeResponse? response,
    ConciergeErrorKind? errorKind,
  }) {
    return ConciergeState(
      isLoading: isLoading ?? this.isLoading,
      response: response,
      errorKind: errorKind,
    );
  }
}

enum ConciergeErrorKind {
  // 503: サーバー側未設定
  notConfigured,
  // 502: LLM障害/タイムアウト
  unavailable,
  // 429: レート制限
  rateLimited,
  // その他のネットワーク/4xx/5xx
  unknown,
}

class ConciergeViewModel extends Notifier<ConciergeState> {
  @override
  ConciergeState build() {
    return ConciergeState();
  }

  Future<void> ask(String query) async {
    final trimmed = query.trim();
    if (trimmed.isEmpty) return;
    // 二重送信防止
    if (state.isLoading) return;

    state = ConciergeState(isLoading: true);

    try {
      final repository = ref.read(snackRecipeRepositoryProvider);
      final userId = ref.read(userIdProvider);
      final result = await repository.askConcierge(
        userId: userId,
        query: trimmed,
      );
      state = ConciergeState(isLoading: false, response: result);
    } on ConciergeApiException catch (e) {
      final kind = switch (e.statusCode) {
        503 => ConciergeErrorKind.notConfigured,
        502 => ConciergeErrorKind.unavailable,
        429 => ConciergeErrorKind.rateLimited,
        _ => ConciergeErrorKind.unknown,
      };
      state = ConciergeState(isLoading: false, errorKind: kind);
    }
  }

  void clear() {
    state = ConciergeState();
  }
}

final conciergeViewModelProvider =
    NotifierProvider<ConciergeViewModel, ConciergeState>(
  ConciergeViewModel.new,
);
