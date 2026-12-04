import { apiClient } from "../client";

// Company tag list for the "+ tag" box (components/shared/TagInput).
class TagService {
  /** [{ _id, name, color }] — the company's tags, incl. tags already on records. */
  async list() {
    return apiClient.get("/tags");
  }

  /** Adds a tag. Same name in another case → { tag: <saved one>, existing: true }. */
  async create(name) {
    return apiClient.post("/tags", { name });
  }
}

export const tagService = new TagService();
export default tagService;
