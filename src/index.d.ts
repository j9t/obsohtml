export declare const obsoleteElements: readonly string[];
export declare const obsoleteAttributes: readonly string[];

export interface Options {
  /** Read `html` as JSX: tag names are case-sensitive, and capitalized tags are components, which aren’t checked */
  jsx?: boolean;
}

export declare function checkMarkup(html: string, options?: Options): {
  elements: string[];
  attributes: string[];
};

export interface Occurrence {
  name: string;
  line: number;
  col: number;
}

export declare function locateMarkup(html: string, options?: Options): {
  elements: Occurrence[];
  attributes: Occurrence[];
};