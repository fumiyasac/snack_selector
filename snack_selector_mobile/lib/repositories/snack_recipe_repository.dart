import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:http/http.dart' as http;
import '../models/concierge_response.dart';
import '../models/snack_recipe.dart';
import '../models/recipes_response.dart';

// askConcierge のステータスを判別可能にする専用例外。
// UI側ではstatusCodeを見てメッセージを出し分ける。
class ConciergeApiException implements Exception {
  final int? statusCode;
  final String message;

  ConciergeApiException({required this.statusCode, required this.message});

  @override
  String toString() => 'ConciergeApiException($statusCode): $message';
}

class SnackRecipeRepository {
  final String baseUrl;
  late final String _imageBaseUrl;

  SnackRecipeRepository({
    String? baseUrl,
  }) : baseUrl = baseUrl ?? (Platform.isAndroid ? 'http://10.0.2.2:3000/api' : 'http://localhost:3000/api') {
    final base = this.baseUrl.endsWith('/api')
        ? this.baseUrl.substring(0, this.baseUrl.length - 4)
        : this.baseUrl;
    _imageBaseUrl = base;
  }

  // 相対パス（/images/snacks/...）を絶対URLに変換する
  Map<String, dynamic> _resolveImageUrl(Map<String, dynamic> json) {
    final imageUrl = json['imageUrl'];
    if (imageUrl is String && !imageUrl.startsWith('http')) {
      return {...json, 'imageUrl': '$_imageBaseUrl$imageUrl'};
    }
    return json;
  }

  Future<RecipesResponse> getRecipes({
    int page = 1,
    int limit = 10,
    String? category,
    String? difficulty,
  }) async {
    try {
      final queryParams = <String, String>{
        'page': page.toString(),
        'limit': limit.toString(),
      };

      if (category != null) {
        queryParams['category'] = category;
      }
      if (difficulty != null) {
        queryParams['difficulty'] = difficulty;
      }

      final uri = Uri.parse('$baseUrl/recipes').replace(
        queryParameters: queryParams,
      );

      final response = await http.get(uri);

      if (response.statusCode == 200) {
        final json = jsonDecode(response.body) as Map<String, dynamic>;
        final recipes = (json['recipes'] as List<dynamic>)
            .map((e) => _resolveImageUrl(e as Map<String, dynamic>))
            .toList();
        return RecipesResponse.fromJson({...json, 'recipes': recipes});
      } else {
        throw Exception('Failed to load recipes: ${response.statusCode}');
      }
    } catch (e) {
      throw Exception('Failed to load recipes: $e');
    }
  }

  Future<SnackRecipe> getRecipeById(int id) async {
    try {
      final response = await http.get(Uri.parse('$baseUrl/recipes/$id'));

      if (response.statusCode == 200) {
        final json = jsonDecode(response.body) as Map<String, dynamic>;
        return SnackRecipe.fromJson(_resolveImageUrl(json));
      } else {
        throw Exception('Failed to load recipe: ${response.statusCode}');
      }
    } catch (e) {
      throw Exception('Failed to load recipe: $e');
    }
  }

  Future<void> saveSwipe({
    required int recipeId,
    required String userId,
    required bool liked,
  }) async {
    try {
      final response = await http.post(
        Uri.parse('$baseUrl/swipes'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'recipeId': recipeId,
          'userId': userId,
          'liked': liked,
        }),
      );

      if (response.statusCode != 200) {
        throw Exception('Failed to save swipe: ${response.statusCode}');
      }
    } catch (e) {
      throw Exception('Failed to save swipe: $e');
    }
  }

  Future<List<SnackRecipe>> getFavorites(String userId) async {
    try {
      final response = await http.get(Uri.parse('$baseUrl/favorites/$userId'));

      if (response.statusCode == 200) {
        final List<dynamic> json = jsonDecode(response.body);
        return json
            .map((e) => SnackRecipe.fromJson(_resolveImageUrl(e as Map<String, dynamic>)))
            .toList();
      } else {
        throw Exception('Failed to load favorites: ${response.statusCode}');
      }
    } catch (e) {
      throw Exception('Failed to load favorites: $e');
    }
  }

  // AIコンシェルジュ呼び出し。タイムアウト20秒。
  // 2xx以外は ConciergeApiException を投げるので、呼び出し側で statusCode を見て処理する。
  Future<ConciergeResponse> askConcierge({
    required String userId,
    required String query,
  }) async {
    try {
      final response = await http
          .post(
            Uri.parse('$baseUrl/concierge'),
            headers: {'Content-Type': 'application/json'},
            body: jsonEncode({'userId': userId, 'query': query}),
          )
          .timeout(const Duration(seconds: 20));

      if (response.statusCode == 200) {
        final json = jsonDecode(response.body) as Map<String, dynamic>;
        final items = (json['items'] as List<dynamic>).map((e) {
          final item = e as Map<String, dynamic>;
          return {...item, 'recipe': _resolveImageUrl(item['recipe'] as Map<String, dynamic>)};
        }).toList();
        return ConciergeResponse.fromJson({...json, 'items': items});
      }
      throw ConciergeApiException(
        statusCode: response.statusCode,
        message: 'HTTP ${response.statusCode}',
      );
    } on ConciergeApiException {
      rethrow;
    } on TimeoutException {
      throw ConciergeApiException(statusCode: null, message: 'timeout');
    } catch (e) {
      throw ConciergeApiException(statusCode: null, message: e.toString());
    }
  }

  Future<List<String>> getCategories() async {
    try {
      final response = await http.get(Uri.parse('$baseUrl/categories'));

      if (response.statusCode == 200) {
        final List<dynamic> json = jsonDecode(response.body);
        return json.map((e) => e as String).toList();
      } else {
        throw Exception('Failed to load categories: ${response.statusCode}');
      }
    } catch (e) {
      throw Exception('Failed to load categories: $e');
    }
  }
}
