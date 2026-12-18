export type Category =
  | "Sermons"
  | "SOP Studies"
  | "Bible Study"
  | "Prayer Journal"
  | "Reflections"
  | "Library";

export type Entry = {
  id: string;
  title: string;
  category: Category;
  entry_date: string;
  tags: string[];
  body: string;
  created_at: string;
  updated_at: string;
};

export type Attachment = {
  id: string;
  entry_id: string;
  file_name: string;
  file_path: string;
  public_url: string;
  created_at: string;
};

export const categories: Category[] = [
  "Sermons",
  "SOP Studies",
  "Bible Study",
  "Prayer Journal",
  "Reflections",
  "Library",
];

export const isCategory = (value: unknown): value is Category =>
  typeof value === "string" && (categories as string[]).includes(value);
