import 'package:flutter/material.dart';
import 'package:cached_network_image/cached_network_image.dart';
import '../models/snack_recipe.dart';

class RecipeCard extends StatelessWidget {
  final SnackRecipe recipe;
  final VoidCallback? onTap;
  // Heroのタグ。IndexedStackで複数タブに同一レシピが同時に居る場合、タブ毎に
  // 違う接頭辞を渡して衝突を避ける。null時はHero無し。
  final String? heroTag;

  const RecipeCard({
    super.key,
    required this.recipe,
    this.onTap,
    this.heroTag,
  });

  @override
  Widget build(BuildContext context) {
    return Card(
      clipBehavior: Clip.antiAlias,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(color: const Color(0xFFEEE8E4), width: 1),
      ),
      child: InkWell(
        onTap: onTap,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // 画像 (詳細画面の見出し画像とHero遷移で繋ぐ)
            AspectRatio(
              aspectRatio: 3 / 2,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  _maybeHero(
                    // Hero飛行中に画像ロードがチラつかないよう fadeInDuration を短くする。
                    // 到着先でもキャッシュから即描画されるため、ユーザー体感は滑らか。
                    child: CachedNetworkImage(
                      imageUrl: recipe.imageUrl,
                      fit: BoxFit.cover,
                      fadeInDuration: const Duration(milliseconds: 120),
                      placeholder: (context, url) => Container(
                        decoration: const BoxDecoration(
                          gradient: LinearGradient(
                            begin: Alignment.topLeft,
                            end: Alignment.bottomRight,
                            colors: [Color(0xFFF5EBE0), Color(0xFFEDE0D4)],
                          ),
                        ),
                        child: const Center(
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: Color(0xFF8D6E63),
                          ),
                        ),
                      ),
                      errorWidget: (context, url, error) => Container(
                        color: const Color(0xFFEFEBE9),
                        child: const Icon(
                          Icons.image_not_supported_outlined,
                          size: 40,
                          color: Color(0xFF8D6E63),
                        ),
                      ),
                    ),
                  ),
                  // カテゴリバッジ
                  Positioned(
                    top: 10,
                    left: 10,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(
                        color: const Color(0xFF4E342E).withValues(alpha: 0.82),
                        borderRadius: BorderRadius.circular(6),
                      ),
                      child: Text(
                        recipe.category,
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          letterSpacing: 0.3,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            // 情報エリア
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // タイトル
                  Text(
                    recipe.name,
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.w700,
                          color: const Color(0xFF1C1B1F),
                          letterSpacing: -0.2,
                          height: 1.3,
                        ),
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                  ),
                  const SizedBox(height: 6),
                  // 説明
                  Text(
                    recipe.description,
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          color: const Color(0xFF7A6960),
                          height: 1.5,
                        ),
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                  ),
                  const SizedBox(height: 12),
                  // メタ情報
                  Row(
                    children: [
                      _buildChip(
                        Icons.timer_outlined,
                        '${recipe.prepTime}分',
                      ),
                      const SizedBox(width: 6),
                      _buildChip(
                        Icons.bar_chart,
                        recipe.difficulty,
                      ),
                      if (recipe.calories != null) ...[
                        const SizedBox(width: 6),
                        _buildChip(
                          Icons.local_fire_department_outlined,
                          '${recipe.calories} kcal',
                        ),
                      ],
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  // heroTag が指定されていればHeroで包み、無ければそのまま返す。
  Widget _maybeHero({required Widget child}) {
    if (heroTag == null) return child;
    return Hero(tag: heroTag!, child: child);
  }

  Widget _buildChip(IconData icon, String label) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: const Color(0xFFF5EDE8),
        borderRadius: BorderRadius.circular(6),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 13, color: const Color(0xFF6D4C41)),
          const SizedBox(width: 4),
          Text(
            label,
            style: const TextStyle(
              fontSize: 11,
              color: Color(0xFF5D3A2A),
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }
}
