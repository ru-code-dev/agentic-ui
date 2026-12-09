export const FOLDER = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

const capitalize = (part) => part.charAt(0).toUpperCase() + part.slice(1);

export const componentName = (folder) => folder.split("-").map(capitalize).join("");
