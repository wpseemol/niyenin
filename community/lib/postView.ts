import { api } from "@/lib/api";

const seen = new Set<string>();

/** Tell the API this signed-in user saw the post. One ping per post per page load. */
export function recordPostView(postId: string) {
  if (seen.has(postId)) return;
  seen.add(postId);
  void api(`v1/community/posts/${postId}/view`, { method: "POST" }).catch(() => {
    seen.delete(postId);
  });
}
