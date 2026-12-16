type Child = Node | string | false | undefined

/** Builds an element. Text is always inserted as text, never as HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = Object.assign(document.createElement(tag), props)
  element.append(...children.filter((c): c is Node | string => !!c))
  return element
}

export const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T
