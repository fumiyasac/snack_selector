import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../viewmodels/concierge_viewmodel.dart';
import '../widgets/recipe_card.dart';
import 'recipe_detail_screen.dart';

class ConciergeScreen extends ConsumerStatefulWidget {
  const ConciergeScreen({super.key});

  @override
  ConsumerState<ConciergeScreen> createState() => _ConciergeScreenState();
}

class _ConciergeScreenState extends ConsumerState<ConciergeScreen> {
  final TextEditingController _controller = TextEditingController();
  // 入力例チップ
  static const _chips = <String>[
    '10分でできる',
    '卵なし',
    '和風の気分',
    'チョコが食べたい',
  ];

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _submit() {
    final text = _controller.text.trim();
    if (text.isEmpty) return;
    ref.read(conciergeViewModelProvider.notifier).ask(text);
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(conciergeViewModelProvider);
    final isLoading = state.isLoading;

    return Scaffold(
      appBar: AppBar(
        title: const Text('AIに相談'),
        elevation: 0,
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                TextField(
                  controller: _controller,
                  enabled: !isLoading,
                  maxLength: 200,
                  minLines: 1,
                  maxLines: 3,
                  decoration: const InputDecoration(
                    hintText: '例: 卵なしで30分以内に作れるおやつ',
                    border: OutlineInputBorder(),
                  ),
                  onChanged: (_) => setState(() {}),
                  onSubmitted: (_) => _submit(),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  children: _chips
                      .map(
                        (c) => ActionChip(
                          label: Text(c),
                          onPressed: isLoading
                              ? null
                              : () {
                                  setState(() {
                                    _controller.text = c;
                                  });
                                },
                        ),
                      )
                      .toList(),
                ),
                const SizedBox(height: 8),
                ElevatedButton(
                  onPressed:
                      isLoading || _controller.text.trim().isEmpty ? null : _submit,
                  child: isLoading
                      ? const SizedBox(
                          height: 16,
                          width: 16,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: Colors.white,
                          ),
                        )
                      : const Text('相談する'),
                ),
              ],
            ),
          ),
          Expanded(child: _buildResult(context, state)),
        ],
      ),
    );
  }

  Widget _buildResult(BuildContext context, ConciergeState state) {
    if (state.isLoading) {
      return const Center(child: CircularProgressIndicator(strokeWidth: 2));
    }
    final errorKind = state.errorKind;
    if (errorKind != null) {
      return _buildError(context, errorKind);
    }
    final response = state.response;
    if (response == null) {
      return const Center(
        child: Padding(
          padding: EdgeInsets.all(32),
          child: Text(
            '要望を入力して「相談する」を押してください。',
            textAlign: TextAlign.center,
          ),
        ),
      );
    }
    if (response.items.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Text(
            response.message.isEmpty ? '候補が見つかりませんでした。' : response.message,
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.bodyLarge,
          ),
        ),
      );
    }
    return ListView.builder(
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
      itemCount: response.items.length + 1,
      itemBuilder: (context, index) {
        if (index == 0) {
          if (response.message.isEmpty) return const SizedBox(height: 8);
          return Padding(
            padding: const EdgeInsets.only(bottom: 16),
            child: Text(
              response.message,
              style: Theme.of(context).textTheme.titleMedium,
            ),
          );
        }
        final item = response.items[index - 1];
        final heroTag = 'concierge-recipe-${item.recipe.id}';
        return Padding(
          padding: const EdgeInsets.only(bottom: 16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              RecipeCard(
                recipe: item.recipe,
                heroTag: heroTag,
                onTap: () {
                  Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => RecipeDetailScreen(
                        recipe: item.recipe,
                        heroTag: heroTag,
                      ),
                    ),
                  );
                },
              ),
              const SizedBox(height: 8),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: const Color(0xFFFFF7E6),
                  borderRadius: BorderRadius.circular(6),
                ),
                child: Text(
                  '提案理由: ${item.reason}',
                  style: Theme.of(context).textTheme.bodyMedium,
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildError(BuildContext context, ConciergeErrorKind kind) {
    final message = switch (kind) {
      ConciergeErrorKind.notConfigured => 'AI機能はまだ利用できません。しばらく経ってから再度お試しください。',
      ConciergeErrorKind.unavailable => 'AIが混み合っています。少し時間をおいてお試しください。',
      ConciergeErrorKind.rateLimited => 'リクエストが多すぎます。少し時間をおいてお試しください。',
      ConciergeErrorKind.unknown => '通信に失敗しました。接続状況をご確認ください。',
    };
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Icon(Icons.error_outline, size: 48, color: Color(0xFFB71C1C)),
            const SizedBox(height: 16),
            Text(
              message,
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.titleMedium,
            ),
          ],
        ),
      ),
    );
  }
}
