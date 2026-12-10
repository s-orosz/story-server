import bundledStory from "./storyDefinition.json";
import { parseStoryDefinition } from "./validateStoryDefinition";

export const storyData = parseStoryDefinition(bundledStory);