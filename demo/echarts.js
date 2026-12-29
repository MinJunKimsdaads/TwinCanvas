/* 데모 차트에 쓰는 기능만 골라 묶는다 */
import { BarChart, CustomChart, LineChart, PieChart, ScatterChart } from 'echarts/charts';
import { AriaComponent, GridComponent, TooltipComponent } from 'echarts/components';
import { graphic, init, use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';

use([BarChart, CustomChart, LineChart, PieChart, ScatterChart, AriaComponent, GridComponent, TooltipComponent, CanvasRenderer]);
export { graphic, init };
