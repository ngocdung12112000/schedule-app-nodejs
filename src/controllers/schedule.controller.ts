import { Request, Response } from 'express';
import { scheduleService } from '../services/schedule.service';
import { createScheduleSchema, listScheduleSchema } from '../validators/task.validators';

export const scheduleController = {
  async create(req: Request, res: Response) {
    const body = createScheduleSchema.parse(req.body);
    const task = await scheduleService.create({ ...body, correlationId: req.correlationId });
    res.status(201).json({ success: true, data: task });
  },

  async push(req: Request, res: Response) {
    const body = createScheduleSchema.parse(req.body);
    const task = await scheduleService.push({ ...body, correlationId: req.correlationId });
    res.status(202).json({ success: true, data: task });
  },

  async list(req: Request, res: Response) {
    const query = listScheduleSchema.parse(req.query);
    const result = await scheduleService.findAll(query);
    res.json({
      success: true,
      data: result.data,
      meta: {
        total: result.total,
        page: query.page,
        limit: query.limit,
        totalPages: Math.ceil(result.total / query.limit),
      },
    });
  },

  async getById(req: Request, res: Response) {
    const task = await scheduleService.findById(req.params['id'] as string);
    res.json({ success: true, data: task });
  },

  async cancel(req: Request, res: Response) {
    const task = await scheduleService.cancel(req.params['id'] as string);
    res.json({ success: true, data: task });
  },

  async pause(req: Request, res: Response) {
    const task = await scheduleService.pause(req.params['id'] as string);
    res.json({ success: true, data: task });
  },

  async resume(req: Request, res: Response) {
    const task = await scheduleService.resume(req.params['id'] as string);
    res.json({ success: true, data: task });
  },
};
