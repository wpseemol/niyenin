export type CommunityAuthor = {
  id: string;
  /** Address of the public page: `/people/<page>`. */
  page: string;
  /** Staff are verified. Everyone else needs a delivered and paid product order. */
  verified: boolean;
  first_name: string;
  last_name: string;
  username: string | null;
  role: string;
  avatar_preset: string | null;
  avatar: { path?: string } | null;
  shop: { id: string; shop_name: string; slug: string; logo: string | null } | null;
};

export type CommunityProduct = {
  id: string;
  name: string;
  slug: string;
  price: string;
  compare_at_price?: string | null;
  thumbnail: string | null;
  shop_name: string | null;
  shop_slug?: string | null;
};

export type CommunityMedia = {
  id: string;
  kind: "image" | "video";
  url: string;
  mime_type: string | null;
  width: number | null;
  height: number | null;
};

export type CommunityPost = {
  id: string;
  /** Used in the address: `/posts/<slug>`. */
  slug: string;
  body: string;
  kind: "text" | "image" | "video" | "mixed";
  audience: "public" | "followers";
  published: boolean;
  like_count: number;
  comment_count: number;
  liked: boolean;
  created_at: string;
  /** Saved live recording. `fresh` is true for 10 minutes after the stage ends. */
  live: { id: string; ended_at: string | null; fresh: boolean } | null;
  author: CommunityAuthor;
  product: CommunityProduct | null;
  media: CommunityMedia[];
};

export type CommunityLive = {
  id: string;
  title: string;
  status: "live" | "ended";
  playback_url: string | null;
  viewer_count: number;
  started_at: string;
  ended_at: string | null;
  host: CommunityAuthor;
  vendor: { id: string; shop_name: string; slug: string } | null;
  featured_product: CommunityProduct | null;
  products: CommunityProduct[];
};

export type CommunityComment = {
  id: string;
  parent_id?: string | null;
  body: string;
  created_at: string;
  updated_at?: string;
  author: CommunityAuthor;
  replies?: CommunityComment[];
};

export type CommunityProfileLinks = {
  whatsapp: string | null;
  facebook: string | null;
  instagram: string | null;
  youtube: string | null;
  tiktok: string | null;
  x: string | null;
  website: string | null;
};

export type CommunityPerson = CommunityAuthor &
  CommunityProfileLinks & {
    bio: string | null;
    city: string | null;
    joined_at: string;
    post_count: number;
    follower_count: number;
    following_count: number;
    following: boolean;
    /** The page's bell is on for the signed-in user. */
    notify: boolean;
    live: { id: string; title: string } | null;
  };

export type CommunityNotification = {
  /** `null` in a real-time message, which is the same for every receiver. */
  id: string | null;
  type: "post" | "live" | "follow" | "like" | "comment";
  actor: CommunityAuthor;
  post: { slug: string; text: string } | null;
  live: { id: string; title: string; open: boolean } | null;
  read: boolean;
  created_at: string;
};

export type SessionUser = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
  username: string | null;
  avatar?: { path?: string } | null;
  /** How other people see this user. */
  author: CommunityAuthor;
  bio: string | null;
  city: string | null;
  whatsapp: string | null;
  facebook: string | null;
  instagram: string | null;
  youtube: string | null;
  tiktok: string | null;
  x: string | null;
  website: string | null;
  /** Has not set up the community page yet. */
  is_new: boolean;
};
