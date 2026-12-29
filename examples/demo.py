def pairs(values):
    return [(x, y) for x in values for y in values]


def running_total(values):
    total = 0
    for value in values:
        total += value
    return total


def two_sum(values, target):
    seen = {}
    for i, x in enumerate(values):
        if target - x in seen:
            return seen[target - x], i
        seen[x] = i
    return None
