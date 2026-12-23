export type ProjectStatus = "planned" | "in_progress" | "completed" | "archived";
export type IdeaStatus = "idea" | "planning" | "in_progress" | "on_hold";

export const PROJECT_STATUS: Record<ProjectStatus, string> = {
  planned: "Planned", in_progress: "In progress", completed: "Completed", archived: "Archived",
};
export const IDEA_STATUS: Record<IdeaStatus, string> = {
  idea: "Idea", planning: "Planning", in_progress: "In progress", on_hold: "On hold",
};

export interface Education { degree: string; institution: string; period: string; details: string }
export interface Profile {
  name: string; title: string; intro: string; about: string; education: Education[]; interests: string[];
  career_objectives: string; email: string; github_url: string; linkedin_url: string; image_url: string;
}
export interface SocialLink { id: number; label: string; url: string; position: number }
export interface Category { id: number; name: string; position: number }
export interface Skill { id: number; name: string; category_id: number | null; proficiency: number | null; icon_url: string; position: number }
export interface Skills { categories: Category[]; skills: Skill[] }
export interface ProjectImage { id: number; url: string; width: number; height: number; position: number }
export interface Project {
  id: number; name: string; description: string; category: string; status: ProjectStatus; technologies: string[];
  github_url: string; live_url: string; visible: boolean; images: ProjectImage[]; created_at: string; updated_at: string;
}
export interface Idea {
  id: number; name: string; description: string; technologies: string[]; status: IdeaStatus;
  published: boolean; image_url: string;
}
export interface Message { id: number; name: string; email: string; subject: string; message: string; is_read: boolean; created_at: string }
export interface Page<T> { items: T[]; total: number; page: number; page_size: number }
export type ProjectPage = Page<Project> & { categories: string[] };
export type MessagePage = Page<Message> & { unread: number };
export interface RecentItem { kind: string; id: number; name: string; at: string }
export interface Overview {
  projects: number; skills: number; ideas: number; messages: number; unread_messages: number;
  recent_projects: RecentItem[]; recently_updated: RecentItem[];
}
export interface User { username: string; must_change_password: boolean }
