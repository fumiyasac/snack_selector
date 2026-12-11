import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../models/snack_recipe.dart';
import '../models/pagination.dart';
import '../providers/providers.dart';

// ViewModelの状態
class RecipeListState {
  final List<SnackRecipe> recipes;
  final bool isLoading;
  final bool isLoadingMore;
  final String? error;
  final Pagination? pagination;
  // 現在適用されているフィルタ条件。null は「フィルタ無し」を表す。
  final String? category;
  final String? difficulty;

  RecipeListState({
    this.recipes = const [],
    this.isLoading = false,
    this.isLoadingMore = false,
    this.error,
    this.pagination,
    this.category,
    this.difficulty,
  });

  // copyWithでは category/difficulty を保持する用途のみに使う。
  // フィルタを「null に戻す」ことが必要な場面では、新しい RecipeListState を直接生成する。
  RecipeListState copyWith({
    List<SnackRecipe>? recipes,
    bool? isLoading,
    bool? isLoadingMore,
    String? error,
    Pagination? pagination,
  }) {
    return RecipeListState(
      recipes: recipes ?? this.recipes,
      isLoading: isLoading ?? this.isLoading,
      isLoadingMore: isLoadingMore ?? this.isLoadingMore,
      error: error,
      pagination: pagination ?? this.pagination,
      category: category,
      difficulty: difficulty,
    );
  }
}

// ViewModel
class RecipeListViewModel extends Notifier<RecipeListState> {
  @override
  RecipeListState build() {
    // build中はstateがまだ初期化されていないためパラメータでフィルタを渡す
    _fetchRecipes(page: 1, category: null, difficulty: null);
    return RecipeListState(isLoading: true);
  }

  Future<void> _fetchRecipes({
    required int page,
    required String? category,
    required String? difficulty,
  }) async {
    try {
      final repository = ref.read(snackRecipeRepositoryProvider);
      final response = await repository.getRecipes(
        page: page,
        limit: 10,
        category: category,
        difficulty: difficulty,
      );

      state = state.copyWith(
        recipes: response.recipes,
        pagination: response.pagination,
        isLoading: false,
      );
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        error: e.toString(),
      );
    }
  }

  // フィルタを指定して1ページ目から取得する。
  // copyWithでは null を区別できないため、ここは RecipeListState を直接組み立てる。
  Future<void> loadRecipes({
    String? category,
    String? difficulty,
  }) async {
    if (state.isLoading) return;

    state = RecipeListState(
      recipes: state.recipes,
      isLoading: true,
      isLoadingMore: false,
      pagination: state.pagination,
      category: category,
      difficulty: difficulty,
    );
    await _fetchRecipes(page: 1, category: category, difficulty: difficulty);
  }

  // 現在保持しているフィルタ条件で次ページを取得する。
  Future<void> loadMore() async {
    if (state.isLoadingMore) return;
    if (state.pagination?.hasMore != true) return;

    state = state.copyWith(isLoadingMore: true);

    try {
      final repository = ref.read(snackRecipeRepositoryProvider);
      final nextPage = (state.pagination?.page ?? 0) + 1;
      final response = await repository.getRecipes(
        page: nextPage,
        limit: 10,
        category: state.category,
        difficulty: state.difficulty,
      );

      state = state.copyWith(
        recipes: [...state.recipes, ...response.recipes],
        pagination: response.pagination,
        isLoadingMore: false,
      );
    } catch (e) {
      state = state.copyWith(
        isLoadingMore: false,
        error: e.toString(),
      );
    }
  }

  // 現在保持しているフィルタ条件で1ページ目から再取得する。
  Future<void> refresh() async {
    state = state.copyWith(isLoading: true, error: null);
    await _fetchRecipes(
      page: 1,
      category: state.category,
      difficulty: state.difficulty,
    );
  }
}

// Provider
final recipeListViewModelProvider =
    NotifierProvider<RecipeListViewModel, RecipeListState>(
  RecipeListViewModel.new,
);
