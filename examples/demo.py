def pairs(values):
    return [(x, y) for x in values for y in values]


def running_total(values):
    total = 0
    for value in values:
        total += value
    return total
