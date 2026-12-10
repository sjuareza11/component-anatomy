---
"@component-anatomy/core": minor
"@component-anatomy/storybook": minor
---

A `markers` option numbers every part at once, outside the component, with a line to each part, and the panel and the docs blocks show the same numbers. A marker moves to the next side with room when its own side is full. A part can pin its `side`, be marked `optional`, and name the `component` it is. In a story the table shows "×N" for a part with several elements and "Not shown" for one with none, from the new `getCounts()` of the controller. A `portals` option finds parts a component renders outside the story, such as a panel in an overlay container. Markers stay inside the story's root element unless `contain: false`. Markers follow parts that move without the canvas resizing. `tableLayout: 'table'` shows the parts as a table with the columns Item, Name, Description, Component and Optional. A part can be found by a CSS `selector` instead of a `data-part` attribute.
