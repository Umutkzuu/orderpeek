#include <vector>

int powers(int n) {
    int count = 0;
    for (long long i = 1; i < n; i *= 2) ++count;
    return count;
}

std::vector<int> doubles(const std::vector<int>& values) {
    std::vector<int> result;
    for (int x : values) result.push_back(x * 2);
    return result;
}
