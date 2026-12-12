import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_card_swiper/flutter_card_swiper.dart';
import '../viewmodels/swipe_viewmodel.dart';
import '../widgets/swipe_card.dart';

class SwipeScreen extends ConsumerStatefulWidget {
  const SwipeScreen({super.key});

  @override
  ConsumerState<SwipeScreen> createState() => _SwipeScreenState();
}

class _SwipeScreenState extends ConsumerState<SwipeScreen> {
  final CardSwiperController _controller = CardSwiperController();

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(swipeViewModelProvider);
    final viewModel = ref.read(swipeViewModelProvider.notifier);

    // スワイプ保存の失敗を一度だけSnackBarで通知してクリアする
    ref.listen<SwipeState>(swipeViewModelProvider, (previous, next) {
      final newError = next.swipeSaveError;
      if (newError != null && previous?.swipeSaveError != newError) {
        ScaffoldMessenger.of(context)
          ..hideCurrentSnackBar()
          ..showSnackBar(
            SnackBar(content: Text('スワイプの保存に失敗しました: $newError')),
          );
        viewModel.clearSwipeSaveError();
      }
    });

    return Scaffold(
      appBar: AppBar(
        title: const Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.cookie, color: Color(0xFF4E342E)),
            SizedBox(width: 8),
            Text('今日のおやつを選ぼう!'),
          ],
        ),
        elevation: 0,
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: () => viewModel.refresh(),
          ),
        ],
      ),
      body: Builder(
        builder: (context) {
          if (state.isLoading) {
            return const Center(
                child: CircularProgressIndicator(strokeWidth: 2));
          }

          if (state.error != null) {
            return Center(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  const Icon(Icons.error_outline,
                      size: 48, color: Color(0xFFB71C1C)),
                  const SizedBox(height: 16),
                  Text(
                    'エラーが発生しました',
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                          color: const Color(0xFF1C1B1F),
                        ),
                  ),
                  const SizedBox(height: 16),
                  ElevatedButton(
                    onPressed: () => viewModel.refresh(),
                    child: const Text('再読み込み'),
                  ),
                ],
              ),
            );
          }

          if (!state.hasRecipes) {
            return Center(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  const Icon(Icons.cookie,
                      size: 48, color: Color(0xFF4E342E)),
                  const SizedBox(height: 16),
                  Text(
                    'すべてのレシピをチェックしました!',
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                          color: const Color(0xFF1C1B1F),
                        ),
                  ),
                  const SizedBox(height: 16),
                  ElevatedButton(
                    onPressed: () => viewModel.refresh(),
                    child: const Text('最初から'),
                  ),
                ],
              ),
            );
          }

          return Column(
            children: [
              // Swipeカード
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.all(16.0),
                  child: CardSwiper(
                    controller: _controller,
                    cardsCount: state.recipes.length,
                    initialIndex: state.currentIndex,
                    onSwipe: (previousIndex, currentIndex, direction) {
                      if (previousIndex >= state.recipes.length) return false;
                      final recipe = state.recipes[previousIndex];
                      if (direction == CardSwiperDirection.right) {
                        viewModel.onSwipeRight(recipe.id);
                      } else if (direction == CardSwiperDirection.left) {
                        viewModel.onSwipeLeft(recipe.id);
                      }
                      return true;
                    },
                    cardBuilder: (context, index, horizontalOffsetPercentage,
                        verticalOffsetPercentage) {
                      if (index >= state.recipes.length) {
                        return const SizedBox.shrink();
                      }
                      final recipe = state.recipes[index];
                      return SwipeCard(recipe: recipe);
                    },
                  ),
                ),
              ),
              // 操作ボタン
              Padding(
                padding: const EdgeInsets.all(24.0),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                  children: [
                    // パスボタン
                    _ActionButton(
                      heroTag: 'pass',
                      onPressed: () => _controller.swipe(CardSwiperDirection.left),
                      backgroundColor: const Color(0xFFF5F0EE),
                      icon: Icons.close_rounded,
                      iconColor: const Color(0xFF78716C),
                      size: 56,
                    ),
                    // 好きボタン（中央・大）
                    _ActionButton(
                      heroTag: 'like',
                      onPressed: () => _controller.swipe(CardSwiperDirection.right),
                      backgroundColor: const Color(0xFFAD1457),
                      icon: Icons.favorite_rounded,
                      iconColor: Colors.white,
                      size: 68,
                    ),
                    // 詳細ボタン
                    _ActionButton(
                      heroTag: 'info',
                      onPressed: () => _showRecipeDetail(context, state.currentRecipe!),
                      backgroundColor: const Color(0xFFF5F0EE),
                      icon: Icons.info_outline_rounded,
                      iconColor: const Color(0xFF78716C),
                      size: 56,
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
            ],
          );
        },
      ),
    );
  }

  void _showRecipeDetail(BuildContext context, dynamic recipe) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(12)),
      ),
      builder: (context) => DraggableScrollableSheet(
        initialChildSize: 0.7,
        minChildSize: 0.5,
        maxChildSize: 0.9,
        expand: false,
        builder: (context, scrollController) => SingleChildScrollView(
          controller: scrollController,
          child: Padding(
            padding: const EdgeInsets.all(24.0),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Center(
                  child: Container(
                    width: 36,
                    height: 4,
                    decoration: BoxDecoration(
                      color: const Color(0xFFBDBDBD),
                      borderRadius: BorderRadius.circular(2),
                    ),
                  ),
                ),
                const SizedBox(height: 24),
                Text(
                  recipe.name,
                  style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                        fontWeight: FontWeight.w600,
                        color: const Color(0xFF1C1B1F),
                      ),
                ),
                const SizedBox(height: 16),
                Text(
                  '材料',
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w600,
                        color: const Color(0xFF1C1B1F),
                      ),
                ),
                const SizedBox(height: 8),
                ...recipe.ingredients.map<Widget>(
                  (ingredient) => Padding(
                    padding: const EdgeInsets.only(bottom: 4.0),
                    child: Text('• $ingredient'),
                  ),
                ),
                const SizedBox(height: 16),
                Text(
                  '作り方',
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w600,
                        color: const Color(0xFF1C1B1F),
                      ),
                ),
                const SizedBox(height: 8),
                ...recipe.steps.asMap().entries.map<Widget>(
                      (entry) => Padding(
                        padding: const EdgeInsets.only(bottom: 8.0),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '${entry.key + 1}. ',
                              style: const TextStyle(
                                fontWeight: FontWeight.w600,
                                color: Color(0xFF4E342E),
                              ),
                            ),
                            Expanded(child: Text(entry.value)),
                          ],
                        ),
                      ),
                    ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _ActionButton extends StatelessWidget {
  final String heroTag;
  final VoidCallback onPressed;
  final Color backgroundColor;
  final IconData icon;
  final Color iconColor;
  final double size;

  const _ActionButton({
    required this.heroTag,
    required this.onPressed,
    required this.backgroundColor,
    required this.icon,
    required this.iconColor,
    required this.size,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onPressed,
      child: Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          color: backgroundColor,
          shape: BoxShape.circle,
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.12),
              blurRadius: 12,
              offset: const Offset(0, 4),
            ),
          ],
        ),
        child: Icon(icon, color: iconColor, size: size * 0.42),
      ),
    );
  }
}
