import { Router } from 'express';
import { scheduleController } from '../controllers/schedule.controller';

const router = Router();

router.post('/', scheduleController.create);
router.post('/push', scheduleController.push);
router.get('/', scheduleController.list);
router.get('/:id', scheduleController.getById);
router.patch('/:id/cancel', scheduleController.cancel);
router.patch('/:id/pause', scheduleController.pause);
router.patch('/:id/resume', scheduleController.resume);

export default router;
