# Changelog

## 0.3.3

- Restore nested matrix bounds, member access, integer casts and division by a positive constant in loop bounds.
- Use declared array dimensions for allocation costs. An index inside a Java initializer no longer adds an extra traversal.
- Restore strict mode in both analyzers.
