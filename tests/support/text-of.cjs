"use strict";
/* The words of a piece of markup: everything outside its tags. */
const textOf = (html) => html.split("<").map((part, i) => i ? part.slice(part.indexOf(">") + 1) : part).join("");
/* A value written into a script: JSON that can't close the script or break its lines. */
const inScript = (value) => JSON.stringify(value).replace(/[<>\u2028\u2029]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
module.exports = { textOf, inScript };
