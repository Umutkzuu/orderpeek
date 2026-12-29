import heapq
import json
import random

class Item:
    comparisons = 0

    def __init__(self, value):
        self.value = value

    def __lt__(self, other):
        Item.comparisons += 1
        return self.value < other.value

def build(values):
    h = []
    for x in values:
        heapq.heappush(h, x)
    return h

def comparisons(n):
    rng = random.Random(n)
    orders = [range(n), reversed(range(n)), [1] * n, rng.sample(range(n), n)]
    counts = []
    for order in orders:
        Item.comparisons = 0
        build([Item(v) for v in order])
        counts.append(Item.comparisons)
    return max(counts)

print(json.dumps([comparisons(2 ** k) for k in range(6, 13)]))
