import {
  IsISO8601,
  IsString,
} from 'class-validator';

export class ScheduleContentDto {
  @IsString()
  @IsISO8601({ strict: true })
  scheduledAt!: string;
}
