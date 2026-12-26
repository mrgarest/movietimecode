import { BlurPower, TimecodeAction } from "@/enums/timecode";
import { ChatbotCommand } from "./chatbot";
import { User } from "./user";
import { OBSSourceRule } from "./obs";
import { TwitchPermission } from "@/enums/twitch";

export type SettingsOBSClientNull = SettingsOBSClient | null;

export interface Settings {
  installedAt: number | null;
  user: User | null;
  grantedTwitchPermissions: TwitchPermission[] | null;
  deviceToken: string | null;
  timeBuffer: number;
  blurPower: BlurPower;
  nudity: TimecodeAction;
  sexualContentWithoutNudity: TimecodeAction;
  eroticSounds: TimecodeAction;
  violence: TimecodeAction;
  sensitiveExpressions: TimecodeAction;
  useDrugsAlcoholTobacco: TimecodeAction;
  prohibitedSymbols: TimecodeAction;
  obsClient: SettingsOBSClientNull;
  obsSourceRules: OBSSourceRule[];
  playerContentCensorshipCommand: TimecodeAction;
  chatbotEnabled: boolean;
  checkStreamLive: boolean;
  editTwitchContentClassification: boolean;
  chatbotCommands: ChatbotCommand[];
  timecodesUsedCount: number;
  movieChecksCount: number;
  rateDialogShown: boolean;
  debugMode: boolean;
}

export interface SettingsOBSClient {
  type: string;
  host: string;
  port: number;
  auth: string;
}
