/** The one function in use of a package that brings no types. */
declare module "d3-voronoi-treemap" {
  type Point = [number, number];
  export type Cell = { value: number; height: number; children?: Cell[]; polygon?: Point[] };
  type Layout = { (root: Cell): void; clip(polygon: Point[]): Layout; prng(chance: () => number): Layout; convergenceRatio(share: number): Layout; maxIterationCount(count: number): Layout; minWeightRatio(share: number): Layout };
  export function voronoiTreemap(): Layout;
}
