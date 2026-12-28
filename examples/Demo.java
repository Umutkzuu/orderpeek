class Demo {
    static int[] doubles(int[] values) {
        int[] result = new int[values.length];
        for (int i = 0; i < values.length; i++) result[i] = 2 * values[i];
        return result;
    }

    static boolean overlap(int[] a, int[] b) {
        for (int x : a)
            for (int y : b)
                if (x == y) return true;
        return false;
    }
}
