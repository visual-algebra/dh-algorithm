# Dedekind–Hasse algorithm

[Play the game](https://visual-algebra.github.io/dh-algorithm/) · [Euclid’s trap](https://visual-algebra.github.io/euclids-trap/) · [Dedekind–Hasse covers](https://visual-algebra.github.io/dedekind-hasse/)

Reach a disk center in as few inversions as possible. Choose one of the nine imaginary quadratic principal ideal domains, then try the starting puzzle or enter your own seed. The game runs locally in a modern browser. Open `index.html` directly to play offline.

## Try the opening puzzle

For $m=-19$ the seed is $z_0=(-2+3\omega)/6$. Select $\omega/2$ and then $(1+\omega)/2$. The successive norms are $36,16,4,0$. The last division is exact and automatic, so this route takes two inversions. Restart to look for a shorter route.

## Rules and scoring

The five norm-Euclidean rings use unit disks. For $m=-19,-43,-67,-163$ the game uses the Minkowski cover through denominators $2,3,4,7$, respectively. At denominator $p$, the disk of radius $1/p$ centered at $(u+v\omega)/p$ appears if $\gcd(v,p)=1$.

A reducing move chooses a displayed center $q/p$ satisfying $|q-pz|<1$. With $z=a/b$ and $sq+tp=1$, the updated pair is

$$
(a',b')=(sa+tb,\ qb-pa).
$$

This preserves the ideal and strictly decreases the denominator norm. When $z=q/p$ the exact division gives $b'=0$, so $a'$ generates the original ideal. A seed already at a displayed center takes zero inversions.

Uncheck **Only disks containing the point** to try general inversions. Boundary choices leave the norm unchanged and exterior choices increase it. Termination is guaranteed in reducing play. The minima and **Show an optimal move** always refer to reducing moves in the fixed cover, including during exploration.

## Implementation and tests

- `math.js` uses exact BigInt arithmetic for fractions, disk membership, Bézout coefficients, ideals and norm comparisons. Breadth-first search identifies a shortest path, combining states related by lattice translations, negation and conjugation.
- `plot.js` draws the cover and move history on a canvas and handles pan, zoom, mouse and touch.
- `app.js` connects the plot, scoring, seed editor, history and controls.

Run `node --test test/math.test.cjs` with a recent version of Node.js. No dependencies or build step are required. GitHub Pages serves the root of the main branch.
