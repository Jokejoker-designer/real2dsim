# real2Dsim

[![Robot đang đi trên nền caro phẳng thì bước sang lối rừng thật rồi ngã](site/media/fall.webp)](site/media/real2dsim_vi.mp4)

Lái robot có chân hoặc có bánh xe trên mặt đất đo từ nơi có thật, ngay trong trình duyệt. Vật lý là MuJoCo, chạy trên máy của bạn. Không cài gì, không cần tài khoản, không quảng cáo.

[Chạy trực tiếp tại real2dsim.com](https://real2dsim.com) · [Xem phim 47 giây](site/media/real2dsim_vi.mp4) · [English](README.md)

Trang, gói tải về và cổng MCP có tiếng Việt và tiếng Anh. Trang theo ngôn ngữ của trình duyệt, đổi bằng nút trên thanh đầu. Cổng MCP trả lời tiếng Việt ở `/mcp?lang=vi`.

Thanh đầu còn có ba mức. Làm quen chỉ có robot, sân, thời tiết và một nút bấm. Tìm hiểu có thêm bộ điều khiển, cảm biến và sơ đồ khối. Kỹ sư có đủ thông số, code, nhật ký và gói tải về. Mức chỉ đổi những gì hiện ra, vật lý và kết quả giữ nguyên. Thêm `?level=3` vào địa chỉ thì trang mở thẳng mức Kỹ sư.

## Chạy thử

Cần [Node.js](https://nodejs.org) bản 20 trở lên, chúng tôi thử trên bản 24.

```
git clone https://github.com/Jokejoker-designer/real2dsim
cd real2dsim
node server/dev.mjs
```

Mở http://localhost:8120. Không có bước build, không phải tải gì từ npm.

## Sáu sân tập

Mỗi sân là một đoạn cắt từ bộ dữ liệu [GrandTour](https://huggingface.co/datasets/leggedrobotics/grand_tour_dataset), do robot ANYmal mang ba LiDAR đi đo.

| Sân | Tên trên trang | Độ dốc thường gặp quanh lối đi | Đoạn ANYmal đã đi |
|---|---|---|---|
| `duong-nhua` | Đường nhựa ven đồi | 3,6° | 13,1 m |
| `cong-truong` | Bãi công trường | 2,3° | 10,2 m |
| `loi-la-rung` | Lối lá rụng | 10° | 7,3 m |
| `loi-da` | Lối đá trong rừng thông | 13,5° | 9,5 m |
| `doc-rung` | Dốc rừng | 17,9° | 10,1 m |
| `bai-go-rung` | Lối bãi gỗ ven rừng | 4,6° | 18,1 m |

Độ cao mặt đất là số đo LiDAR, ô 5 cm. Ô nào không có điểm thì nối từ ô sát bên, xa nhất 0,65 m, xa hơn nữa thì để trống. Bảng Nguồn trên trang ghi rõ từng sân đo được bao nhiêu phần.

Ma sát và độ lún chưa đo. Ma sát đang để 0,8 cho mọi chỗ, mặt đất cứng trừ khi bạn bật nền lún.

## Các robot

Trang có sẵn sáu robot. Mỗi số là số lần đi hết lối của ANYmal trong bốn lần chạy. Bốn lần xuất phát lệch nhau vài cm và vài độ, mỗi lần có 90 giây mô phỏng.

| Robot | Đường nhựa | Bãi công trường | Lối lá rụng | Lối đá | Dốc rừng | Lối bãi gỗ |
|---|---|---|---|---|---|---|
| Unitree Go2, bốn chân, dáng đi mẫu của trang | 4 | 4 | 4 | 2 | 2 | 4 |
| SpotMicro, bốn chân, dáng đi mẫu của trang | 4 | 3 | 4 | 4 | 0 | 4 |
| Unitree G1, hình người, policy đã huấn luyện của [MuJoCo Playground](https://github.com/google-deepmind/mujoco_playground) | 3 | 0 | 0 | 0 | 0 | 0 |
| Booster T1, hình người, policy đã huấn luyện của MuJoCo Playground | 4 | 0 | 0 | 0 | 0 | 4 |
| Clearpath Husky A200, bốn bánh, bộ lái mẫu của trang | 4 | 1 | 4 | 4 | 0 | 3 |
| Clearpath Jackal J100, bốn bánh, bộ lái mẫu của trang | 4 | 0 | 3 | 0 | 0 | 4 |

Chạy lại bằng `STARTS=4 node test/robots.mjs`. Các lượt này đều dùng động cơ không biết mệt, không biết nóng. File của SpotMicro không ghi lực động cơ dùng được nên trang tự đoán. Muốn xem nó chạy bằng servo và pin thật thì mở mục Động cơ. Robot hình người thì ngã, còn xe thì kẹt do cấn gầm hoặc có bánh hổng khỏi đất.

Hai policy hình người được tác giả huấn luyện trên sàn phẳng hoặc hơi gồ ghề. Đưa robot hình người qua bốn sân kia là việc chưa ai làm ở đây, hợp làm đồ án.

## Làm được gì

- Nạp URDF của bạn, robot có chân hay có bánh xe đều được, kèm mesh `.stl`, `.obj`, `.dae`, thả cả thư mục hoặc file zip. Trang đoán lực động cơ, độ cứng khớp và thế đứng, đánh dấu chỗ nào là đoán, bạn sửa lại được.
- Lái bằng W A S D, hoặc chạy policy: viết JavaScript ngay trên trang, nạp mạng đã huấn luyện kèm file cấu hình của nó, dùng chương trình Python trên máy bạn, hoặc nối ROS 2. Xem mục "Nạp policy của bạn".
- Đặt các tầng quanh policy: tầng dẫn đường ra lệnh, đoạn mã thứ hai điều khiển tay, động cơ yếu hơn hoặc trễ hơn lúc huấn luyện. Xem mục "Bốn tầng".
- Trước khi robot nhúc nhích, trang báo file của bạn còn thiếu gì: khối lượng, khớp, cảm biến mà policy cần. Xem mục "Kiểm tra trước khi chạy".
- Mở sơ đồ khối để thấy policy đọc gì, trả ra gì và sống nhờ đâu. Robot ngã thì bấm hỏi vì sao. Xem mục "Vì sao ngã?".
- Gắn một trong mười cảm biến giả, từ HC-SR04 đến Hesai XT32. Góc nhìn và số tia theo tài liệu hãng, độ nhiễu theo số đo của người khác nếu có, số nào phải đoán thì có ghi. Trên map của bạn, cảm biến còn thấy các vật đã đặt, đúng theo hình mẫu 3D.
- **[Experimental / Untested]** Robot bốn chân chưa có cảm biến lẫn policy thì gắn thử một con MPU-6050 giả, xem nó giúp được bao nhiêu, rồi tải mã Arduino về. Xem mục "Khối cảm biến".
- **[Experimental / Untested]** Lắp servo, pin và mạch hạ áp thật cho robot, rồi thử quên nối GND hoặc chạy khi pin cạn xem chuyện gì xảy ra. Xem mục "Động cơ, pin và dây điện".
- **[Experimental / Untested]** Chạy thử robot chở trên sân ABU Robocon 2027: gắp khối, leo dốc, đặt vào ô giao, có tính điểm. Xem mục "Robocon 2027".
- Bật thời tiết, tự chỉnh hoặc bốc ngẫu nhiên từ ôn hòa tới khắc nghiệt: mưa ngấm xuống và đọng ở chỗ trũng, gió giật, tuyết, băng, sương mù. Độ bám, đất mềm, lực đẩy vào robot và cảm biến đổi theo. Không số nào đo tại các sân này: trong 105 số độ bám, 36 số có phép đo đã công bố cho loại bề mặt đó, 7 số đo bằng lốp xe, 62 số là ước lượng.
- Rải thêm đá cản nhân tạo dọc lối đi (đá sỏi rải hoặc đá lở, mặc định tắt) theo mã seed, mật độ và kích cỡ để thử độ bền dáng đi và domain randomization. Từng khối đá là đa diện lồi bám sát độ dốc, cản vật lý trong MuJoCo, bị tia cảm biến và `height_scan` nhìn thấy, và tách riêng được trong “Vì sao ngã?”.
- Tải sân về, huấn luyện bằng Python và MuJoCo trên máy mình. Policy nhận cùng những con số như trên trang, và bộ Python đọc được file `policy.json` trang lưu ra.
- Mang map nhà bạn, ngõ nhà bạn hoặc một cảnh MuJoCo vào. Xem mục "Mang map của bạn vào".
- Nối trợ lý AI qua MCP ở địa chỉ `/mcp`. Trợ lý phải cho bạn đọc luật và dùng dòng ghi nguồn do chính bạn viết.

```
pip install mujoco numpy
python real2dsim_env.py --sensor xt32
python real2dsim_env.py --weather storm
python real2dsim_env.py --obstacles rockfall
python real2dsim_env.py --policy my.onnx --settings policy.json --speed 0.5
python real2dsim_env.py --policy my.onnx --settings policy.json --noise 1
```

## Nạp policy của bạn

Thả file mạng và file cấu hình lúc huấn luyện vào trang. Thứ tự khớp, tỉ lệ, số khung quá khứ, nhịp chạy, kp, kd và thế đứng đều lấy từ file cấu hình. Trang cho xem nó đã hiểu gì, rồi cho policy đi thử vài giây trên sàn phẳng.

| Huấn luyện bằng | File cần thả | Đọc từ file đã công bố và đi được |
|---|---|---|
| Isaac Lab, mẫu của Isaac Sim | `.pt` và `env.yaml` | 2 trên 2 |
| Isaac Lab, checkpoint rsl_rl của NVIDIA | chỉ `.pt` | 9 trên 11 |
| Isaac Lab, checkpoint skrl của NVIDIA | chỉ `.pt` | 3 trên 11 |
| Unitree RL Lab | `.onnx` và `deploy.yaml` | 1 trên 1 |
| unitree_rl_gym | `.pt` và file `.yaml` của nó | 4 trên 4 |
| rl_sar | `.pt`, `config.yaml`, `base.yaml` | 13 trên 13 |
| MuJoCo Playground | chỉ `.onnx` | 2 trên 2 |

"Đi được" nghĩa là 16 giây trên sàn phẳng không ngã, và đạt ít nhất một nửa tốc độ yêu cầu 0,5 m/s. Không nhập tay số nào. Robot là file URDF do hãng hoặc các dự án này công bố: A1, Go1, Go2, Go2W, B2, B2W, G1, H1, H1_2, ANYmal B, C, D, Lite3, D1, L4W4, TITA, GR1T1, GR1T2 và Berkeley Humanoid. Đi được trên sàn phẳng chưa có nghĩa là qua được sáu sân thật.

Mười policy chưa đi được: tám mạng của ANYmal, A1, Go1, Go2 đứng vững nhưng không tiến lên khi nhận lệnh đi sau lúc đứng yên. Hai mạng Cassie không khớp với file URDF chúng tôi tìm được, vì tên khớp khác nhau. Chưa rõ tám mạng đầu có như vậy trong Isaac Lab hay không.

- Trang còn đọc `_config.py` của legged_gym và mạng GRU, CNN dạng ONNX. Phần này mới so số với một chương trình thứ hai hoặc onnxruntime, chưa cho robot đi thử bằng policy đã công bố.
- **[Experimental / Untested]** Đã có phần đọc checkpoint `rl_games` và `Stable-Baselines3` trong `site/lib/torch.js` nhưng chưa chạy thử với file thật nào.
- Không có file cấu hình thì trang thử các cách đọc quen thuộc, giữ cách đi tốt nhất và ghi rõ là đoán.
- File không khớp thì trang từ chối, nói lý do, robot giữ thế đứng. Dáng đi mẫu không bao giờ chạy thay.
- Nút "Lưu policy.json" ghi mọi thứ trang đã hiểu vào một file, thả lại là dùng được.
- Nhiễu cảm biến ở đầu vào của policy mặc định tắt. Mức nhiễu lấy từ file cấu hình lúc huấn luyện hoặc do bạn nhập, tăng được tới năm lần. File không ghi mức thì trang nói rõ và không tự chọn thay. Bộ Python cộng đúng những con số đó khi chạy với `--noise`.
- Policy bám theo chuyển động mẫu, như bài nhảy, thì bị từ chối.

Tự kiểm với file của bạn: `node test/policies.mjs cases.json`. Policy và robot trong bảng không nằm trong kho này.

### Kiểm tra trước khi chạy

Thả robot hoặc policy vào, trang đối chiếu các file với nhau trước khi robot bước bước đầu tiên. Kết quả nằm ở đầu bảng Robot.

| Trang xem | Robot đứng chờ khi | Chỉ nhắc khi |
|---|---|---|
| Khối lượng | URDF không ghi khối lượng của phần nào và bạn cũng chưa nhập | vài phần thiếu khối lượng, hoặc quán tính vô lý |
| Khớp | policy điều khiển những khớp mà robot không có | tên khớp chỉ gần giống, thiếu giới hạn góc hoặc mô-men |
| Cảm biến | bản khai bắt buộc có một cảm biến mà robot không có, hoặc nhắc tới link, khớp không tồn tại | policy cần độ cao mặt đất, tốc độ thân hoặc IMU mà URDF không ghi cảm biến nào đo được |
| Policy | policy không khớp với robot này | trang phải đoán cách đọc policy |

Robot đang chờ thì bạn vẫn bấm cho chạy được, trừ khi policy hoàn toàn không chạy nổi.

Khối lượng trong URDF hay là số đoán, nên ở bảng Robot có ô nhập cân nặng cả con. Cân robot thật, tính cả pin, rồi nhập vào. Trang nhân mọi khối lượng và quán tính với cùng một hệ số, còn URDF không ghi khối lượng nào thì chia theo thể tích từng phần. Các file bạn lưu ra đều mang cân nặng đã nhập.

Nút "Lưu bản khai robot" ghi ra `robot_policy_manifest.json`, trong đó có tên khớp và chỗ gắn cảm biến. Sửa xong thả lại vào trang.

### Python và ROS 2

- **Policy bằng Python:** `python serve_policy.py my.onnx` (hoặc `.pt`, hoặc file `.py` của bạn) trả lời trang qua WebSocket trên máy bạn. File này có trong mỗi gói tải về và ở `/kit/serve_policy.py`. Mô phỏng chờ từng câu trả lời, nên chương trình chậm vẫn cho kết quả như chương trình nhanh. Chỉ trang này nối được vào. Muốn script của bạn cũng nối được thì chạy thêm `--allow-no-origin`. Với policy mẫu của G1, góc đặt lệch trang dưới 0,00001 rad.
- **ROS 2:** chạy `rosbridge_server` trên máy bạn rồi nối từ bảng Điều khiển. Mỗi giây mô phỏng trang gửi `/clock`, `/joint_states`, `/imu/data` 100 lần, `/odom` và `/tf` 50 lần. Trang nhận `/cmd_vel` (Twist hoặc TwistStamped) và lệnh khớp dạng JointState, JointTrajectory hoặc Float64MultiArray. Đã thử với ROS 2 Jazzy thật.
- Lần nối đầu, Chrome và Edge hỏi quyền truy cập mạng nội bộ. Chọn Cho phép. Sau đó trang nối được tới máy của bạn ở `127.0.0.1`, hoặc tới robot bằng địa chỉ số, ví dụ `ws://192.168.1.20:9090`. Trình duyệt khác có thể từ chối cách thứ hai.

### Bốn tầng

| Tầng | Nhịp | Làm gì |
|---|---|---|
| Dẫn đường | 10 lần mỗi giây | Ra tốc độ và hướng quay: phím của bạn, một hàm JavaScript ngắn, hoặc ROS 2 |
| Policy | như lúc huấn luyện | Điều khiển các khớp nó đã học |
| Khớp còn lại | 50 lần mỗi giây | Khớp policy bỏ ra thì đứng yên, hoặc theo hàm JavaScript thứ hai |
| Động cơ | mỗi bước | Độ trễ, lực, độ cứng, để xem policy chịu được tới đâu |

Đổi được từng tầng mà các tầng kia giữ nguyên. Trang liệt kê chuyện gì xảy ra trước trong một lần chạy, ví dụ "gối trái chạm trần lực lúc 4,1 giây, thân nghiêng lúc 4,4 giây, ngã lúc 4,7 giây". Đây là thứ tự thời gian, chưa phải bằng chứng về nguyên nhân. Cả cách lắp lưu được thành một file zip, mỗi lần chạy lưu được thành CSV gồm trạng thái và lệnh của mọi tầng. Mã đi kèm file zip chỉ chạy khi bạn bấm nút.

Policy chỉ điều khiển chân thì trang giữ các khớp còn lại đủ chắc để chúng tự mang được khối lượng của mình. Dùng độ cứng mềm của một policy khác thì eo lắc và G1 ngã 6 trên 6 lần; có quy tắc này thì 0 trên 6.

### Vì sao ngã?

Giờ nhiều người nhờ AI viết policy, viết xong lại không biết nó đi được nhờ đâu. Sơ đồ khối vẽ policy đúng như lúc nó chạy, và có hai nút để thử nó. Mọi thứ chạy trên máy bạn, policy không gửi đi đâu.

- **Bịt thử từng đầu vào.** Trang bịt lần lượt từng đầu vào rồi cho robot đi lại. Biết "bịt cảm giác nghiêng thì ngã 4 trong 4 lượt" có ích hơn nhìn hình vẽ mạng nơ-ron.
- **Vì sao ngã?** Trang chạy lại đúng lượt vừa ngã, khớp từng chữ số. Sau đó mỗi lần bỏ một thứ: độ trễ, động cơ yếu, băng, gió, hình dạng mặt đất. Một khối chỉ đỏ khi có nó thì robot cứ ngã, bỏ nó ra thì 12 lượt ngã nhiều nhất 2, và xác suất do may rủi dưới 1 phần 1000. Mười hai lượt xuất phát lệch nhau một chút. Không đủ chừng đó thì trang nói là chưa rõ.

Kết quả chia ba phần: cái đo được, cái đã thử, và cái từ đây không ai biết được.

| Phép kiểm | Kết quả |
|---|---|
| Giấu lỗi bằng cách bốc ngẫu nhiên, 18 cú ngã | tìm đúng 15, 3 lần nói "chưa rõ", không đổ lỗi sai lần nào |
| Luật cũ, cùng kiểu bốc ngẫu nhiên | 20 ca thì có 1 ca đổ lỗi cho độ trễ 10 ms vô hại, nên luật được siết lại và bốc lại toàn bộ ca mới |
| MuJoCo 4.2.0 chính thức cho Python chạy lại ba cú ngã và các lượt đối chứng | lượt nào cũng ra cùng kết cục, khớp lệch dưới 0,00001 rad khi cứ nửa giây đặt lại một lần |
| onnxruntime chạy policy của G1 | câu trả lời lệch nhiều nhất 0,0000018 |
| Chương trình gốc của tác giả policy (MuJoCo Playground), cùng các lỗi đó | trễ lệnh ngã 12 trong 12, động cơ yếu ngã 12 trong 12, không lỗi ngã 0 trong 12 |
| Các file trang ghi ra | đúng [JSON Schema](site/schema), kiểm bằng Ajv |

Bạn tự kiểm được từng kết quả. Nút "Lưu để tự kiểm chứng" cho một file zip có cảnh MuJoCo, mọi lệnh gửi tới khớp và một file Python:

```
pip install mujoco==4.2.0 numpy scipy onnxruntime
python check_run.py real2dsim_check.zip
```

Chưa có công cụ độc lập nào kiểm những điểm sau:

- `[CHƯA KIỂM CHỨNG ĐỘC LẬP]` Robot thật. Nguyên nhân tìm được ở đây có thể không phải nguyên nhân trên máy thật, nơi khớp có độ rơ và pin tụt áp.
- `[CHƯA KIỂM CHỨNG ĐỘC LẬP]` Isaac Lab và unitree_mujoco. Hai bên đó tính va chạm theo cách khác, nên một lượt sát giới hạn có thể kết thúc khác.
- `[CHƯA KIỂM CHỨNG ĐỘC LẬP]` Độ bám 0,8 trên các sân khô. Đây là số ước lượng, chưa ai đo tại chỗ.
- `[CHƯA KIỂM CHỨNG ĐỘC LẬP]` Đất lún. Phần này do trang tự tính nên MuJoCo chính thức không chạy lại được, và file zip lúc đó không có cảnh.

## Khối cảm biến

**[Experimental / Untested]** Dành cho robot bốn chân, mỗi chân ba khớp, chưa có cảm biến lẫn policy. Trang gắn một con MPU-6050 giả lên robot, nối nó với một đoạn mã giữ thăng bằng và một dáng đi. Bấm "Tự chỉnh cho robot này" thì trang tìm bộ số hợp với robot. Sau đó trang cho xem có khối và không có khối thì robot đứng vững và đi tiếp được bao nhiêu lượt, đếm trên những lượt chưa dùng để chỉnh.

Chọn đúng servo bạn có, hoặc gõ hai con số trên tờ thông số:

| Servo | Tờ thông số | Dáng đi mẫu cõng được | Số lượt đứng vững, không khối và có khối |
|---|---|---|---|
| DS3235 | 35 kg·cm, 0,11 giây cho 60°, ở 7,4 V | tới 5,3 kg, mức nặng nhất đã thử | 25 và 48 trên 48, ở 5,3 kg |
| DS3225 | 25 kg·cm, 0,14 giây cho 60°, ở 6,8 V | tới 4 kg | 9 và 47 trên 48, ở 4 kg |
| MG996R | 11 kg·cm, 0,14 giây cho 60°, ở 6 V | tới 2 kg | 7 và 45 trên 48, ở 2 kg |

Đây là kết quả mô phỏng của một con SpotMicro ở 2, 2,5, 3, 4 và 5,3 kg. Robot của bạn sẽ ra số khác.

Trang có hai bộ số ban đầu, một cho servo hobby và một cho động cơ hộp số. Trên năm robot servo mô phỏng, chưa chỉnh gì, bộ cho servo đứng vững 219 trên 240 lượt bị xô ngang. Bộ cho động cơ hộp số chỉ được 95, còn không gắn khối thì 44.

Thấy có ích thì tải mã Arduino. Mã điều khiển servo qua mạch PCA9685 từ ESP32, ESP32-C3 hoặc ESP8266, hoặc xuất thẳng từ chân của ESP32 thường. Nạp lần đầu, mã chỉ in góc ra màn hình, servo đứng yên cho tới khi bạn tự bật. Chúng tôi đã so mã với trang: suốt một lượt đi, góc khớp lệch dưới 0,0003 rad.

Những điểm chưa kiểm được:

- Mã chưa chạy trên robot thật nào.
- Không tờ thông số nào ghi servo lệch bao nhiêu độ thì kéo hết sức. Trang lấy 2 độ, và con số servo gồng nặng hay nhẹ chủ yếu do chỗ đoán này.
- Servo trễ và rơ chỉ được tính khi bạn chọn "Hàng thực tế" trong mục Động cơ. Chưa mô phỏng thân rung theo động cơ, hay cú xô từ phía trước và phía sau.
- Cân nặng bạn nhập được chia đều cho mọi phần. Thử dồn phần nặng thêm vào thân thì robot dùng MG996R vẫn đứng vững gần bằng ấy lượt, nhưng trang lại báo là khối làm hỏng dáng đi.

## Động cơ, pin và dây điện

**[Experimental / Untested]** Robot vừa mở lên dùng động cơ hoàn hảo: lúc nào cũng đủ lực, pin không cạn, máy không nóng. Mục Động cơ cho bạn thay bằng đồ mua được ngoài tiệm: servo hoặc động cơ, pin, mạch hạ áp và dây nối. Từ đó trang tính điện áp, dòng và nhiệt ở từng bước, nguồn cấp được bao nhiêu thì khớp khỏe bấy nhiêu. Phần lớn số liệu lấy từ tờ thông số của hãng. Số nào phải đoán thì ghi rõ trong bảng.

Servo có hai loại để chọn. "Chuẩn hãng" có lực và tốc độ đúng tờ thông số. "Hàng thực tế" chỉ còn 80% lực, trễ thêm 30 ms và khớp rơ 1,5°, vì ngoài tiệm có cả hàng nhái và hàng kém. Cũng con SpotMicro dùng servo DS3235, mỗi ô năm lượt 30 giây trên đường nhựa, đứng ở những chỗ cách nhau vài cm:

| Cân nặng | Chuẩn hãng | Hàng thực tế |
|---|---|---|
| 3 kg | 2,0 tới 2,6 m, ngã một lượt | 2,1 tới 2,4 m |
| 4 kg | 2,2 tới 2,7 m | 1,8 tới 2,4 m |
| 5,3 kg | 1,8 tới 2,0 m | 0,1 tới 0,3 m, gần như không đi nổi |

Rồi bạn thử làm sai. Bảng dưới là SpotMicro nặng 5,3 kg, servo DS3235 chuẩn hãng, pin 2S, chạy 30 giây trên đường nhựa. Trừ dòng cuối, mỗi dòng là năm lượt, đứng ở những chỗ cách nhau vài cm:

| Lỗi | Không tự bảo vệ | Có tự bảo vệ |
|---|---|---|
| Không lỗi | tiến được 1,8 tới 2,0 m theo lối | 1,4 tới 1,8 m, áp sụt thì đi chậm lại |
| Quên nối chung GND | servo quay loạn, 4 trên 5 lượt ngã ở giây 6 tới 8 | ngắt điện động cơ ở giây 1,1 tới 1,3 |
| Pin còn 5% | khớp buông 4 tới 22 lần, vẫn lê được 0,9 tới 1,8 m | nằm xuống ở giây 2,5 |
| Mạch hạ áp 3 A cho cả 12 servo | khớp buông hơn 1.000 lần, thân sụp dần rồi ngã ở giây 13 tới 24 | nằm xuống ở giây 2,5 |
| Lấy điện servo từ chân 5V của Arduino | áp tụt còn 0,1 V, ngã ở giây 15 tới 19 | nằm xuống ở giây 2,5 |
| Mạch điều khiển ăn chung nguồn với servo | mạch điều khiển khởi động lại, ngã ở giây 12 tới 22 | nằm xuống ở giây 4,4 tới 5,4 |
| Cắm servo 7,4 V thẳng vào pin 3S | cháy ngay | cháy ngay |

- Tự bảo vệ là mấy luật nằm trong bộ điều khiển. Pin yếu, áp sụt liên tục, mạch hạ áp quá dòng hay động cơ nóng thì robot đi chậm lại một nửa, sau đó nằm xuống và tắt động cơ. Điện hồi lại thì nó đứng dậy đi tiếp một lần, yếu nữa thì nằm hẳn.
- Phải nằm hẳn xuống bụng vì khuỵu nửa chừng còn tốn điện hơn. Cũng con SpotMicro này, đứng gần thẳng chân hết 1,5 A, khuỵu còn 40% chiều cao thì hết 4,0 A.
- Mất GND chung thì lệnh nào cũng có thể sai, kể cả lệnh nằm xuống. Chỉ còn cách ngắt nguồn động cơ. Robot thật cần một rơ-le hoặc công tắc riêng cho việc này.
- Lắp servo thì trang đổi sang dáng đi đơn giản, chỉ ra lệnh góc, vì servo hobby chỉ nhận được chừng đó. Dáng này đi chậm trên đất gồ ghề: 30 giây tiến chưa tới 2 m, trong khi dáng mẫu với động cơ hoàn hảo đi hết lối 13 m trong 49 giây. Lỗi không nằm ở nguồn điện, vì cho dáng đơn giản dùng động cơ hoàn hảo nó cũng không nhanh hơn.
- "Vì sao ngã?" chỉ ra được lỗi do nguồn điện. Trang chạy lại cú ngã 12 lần với nguồn hoàn hảo rồi xem robot còn ngã không.

Những điểm chưa kiểm được:

- Chưa có lượt nào được so với robot, pin hay mạch hạ áp thật.
- Số phỏng đoán: mức áp làm servo buông khớp (3,9 V), độ loạn khi thiếu GND, nhiệt độ làm servo cháy (130 °C), và pin gần cạn thì yếu đi bao nhiêu.
- `[CHƯA KIỂM CHỨNG ĐỘC LẬP]` Servo hàng thực tế. Con số 80% lấy từ một con DS3225 [có người tự đo](https://www.rockcrawler.de/thread/44471-der-servo-test-thread-ist-den-werksangaben-zu-trauen/?pageNo=4), không rõ hàng thật hay nhái. Sau đó chúng tôi tìm được chín lần người chơi tự kéo cân: từ 59% tới 89%, mức giữa là 69%, nên 80% còn hơi mạnh so với đa số servo. Địa chỉ từng bài nằm trong `site/lib/measured.js`. Trễ và rơ đo trên một robot bốn chân thật dùng servo cỡ 25 kg·cm.
- Cắm ngược cực, thiếu tụ, áp vọt khi động cơ phanh gấp và giắc quá nhỏ chỉ có lời giải thích trong bảng, trang chưa mô phỏng.
- Bộ Python chưa có phần này, động cơ trong đó vẫn hoàn hảo.

## Robocon 2027

**[Experimental / Untested]** Trang riêng `robocon.html`, có sân ABU Robocon 2027, 40 khối đất, 12 khối trời và quả bóng Mustika. Vật nào cũng gắp, đẩy, xếp và làm rơi được. Số đo lấy từ luật và phụ lục V1.1 (tháng 10/2026), ghi chung trong một file là `site/data/robocon_2027.json`. Đây không phải bản chính thức của ban tổ chức, và vòng trong nước có thể dùng luật khác.

- Chưa có robot thì dùng xe chở mẫu. Xe dựng từ 11 con số như cân nặng, cỡ bánh, hành trình nâng, lực kẹp. Bạn đổi số, xem xe có lọt luật về cỡ và cân nặng không, rồi tải về dạng URDF.
- Có robot rồi thì mở URDF của bạn, miễn là xe chạy bằng bánh. Mỗi khớp còn lại có một thanh trượt, riêng cột nâng và càng kẹp có thêm nút bấm và phím R, F, G.
- Chọn động cơ bánh, pin và mạch hạ áp 5 V theo đồ thật. Trang cộng cân nặng, lực đẩy, dòng và nhiệt, rồi báo khi lựa chọn phạm luật về điện áp hay cân nặng.
- Trang chấm phần việc của robot chở: buông khối nằm gọn trong ô giao thì được 5 điểm. Trang cũng báo khi khối rơi mất trên sàn, khi xe lấn vùng cấm, vươn quá cỡ hoặc mang quá số khối.
- Có sẵn năm xe chở để chọn: bốn xe do chúng tôi tự thiết kế và khung xe Clearpath Jackal. Xe TR Pro có mẫu 3D chi tiết, URDF nằm ở `site/robots/robocon_tr_meshy/`.
- Thử năm kiểu dựng xe mẫu. Một kiểu cân bằng, bốn kiểu còn lại mắc lỗi sinh viên hay gặp: đầu xe nặng, sai tỉ số truyền, khung nặng mà lốp trơn, tải lệch một bên. Trang chỉ đổi số thật như cân nặng, tỉ số truyền, độ bám, nên xe hỏng đúng vì lý do nó sẽ hỏng ngoài xưởng.
- Kẹp thùng carton quá tay thì thành thùng gãy theo nếp và giữ nguyên vết gãy. Kẹp nhẹ thì thành thùng chỉ cong vào rồi bật lại. Mức thùng chịu được, khoảng 70 N mỗi bên, là số phỏng đoán, chưa ai đo thùng thật.
- Đấu với một robot khác ở ba mức, hoặc tắt nó đi. Bạn xem từ chỗ người lái đứng ngoài rào, từ trên robot, từ phía sau xe hoặc cả sân. Cắm tay cầm game hay tay RC qua USB cũng lái được.
- Thêm đồ của bạn bằng file `.zip` hoặc thư mục có file MuJoCo `.xml` kèm hình `.obj`, `.stl`. Vật rời, cửa, nút bấm trong đó gắp, đẩy, bấm được. Động cơ có sẵn trong file thì để tắt.

Trong 180 giây, người lái mẫu giao được 7 khối, tức 35 điểm. Gặp khối to nhất mà luật cho phép thì còn 5 khối, vì cạnh mỗi ngón kẹp chỉ hở vài milimét nên xe phải canh thẳng rồi mới vào.

Những điểm chưa kiểm được:

- Chưa ai đem kết quả ở đây so với robot thật hay sân thật. Ma sát của sàn, thùng carton và má kẹp là số phỏng đoán, bạn sửa được. Độ nảy của bóng và mức hao khi bánh, bóng lăn cũng là phỏng đoán, nằm trong file số liệu.
- Xe nào ở đây cũng rẽ bằng cách trượt bánh. TR Pro có bánh mecanum trong mẫu 3D nhưng chưa chạy ngang được. Bánh omni, khung swerve và giác hút cũng chưa có.
- Robot đối thủ chạy theo chương trình và được dời đi trên lối của nó. Nó không có động cơ hay pin riêng, nên tốc độ của nó không nói lên đối thủ thật nhanh hay chậm.
- Chưa có robot xây. Trang có thể coi như nó lấy khối đi sau 4 giây. Xây tháp, khối trời, Mustika, làm lại và va chạm với đội bạn thì trang chưa chấm.
- Luật không nói rõ lúc đặt khối mà bánh còn trên dốc thì có tính là chạm sàn không. Trang vẫn cộng điểm và nhắc bạn.

## Đối chiếu với số đo của người khác

| Linh kiện | Ai đo | Bản trước | Bây giờ |
|---|---|---|---|
| Livox Mid-360 | [Mitka, Klapa 2025](https://doi.org/10.5194/isprs-archives-XLVIII-1-W6-2025-147-2025) | ✓ | ✓ |
| Hesai XT32 | [GrandTour, ETH Zürich](https://grand-tour.leggedrobotics.com/), `test/xt32_noise.py` | 2,0 × nhiễu | ✓ |
| Velodyne VLP-16 | [Glennie, Kusari, Facchin 2016](https://doi.org/10.5194/isprsarchives-XL-3-W4-55-2016) | 0,6 × nhiễu | ✓ |
| RPLIDAR A1 | [Jafri et al. 2022](https://doi.org/10.1371/journal.pone.0272063) | 1/10 độ lệch | ✓ 9/10 |
| RealSense D435i | [Rustler et al. 2025](https://doi.org/10.1109/ACCESS.2025.3560810) | 0/1 độ lệch | ✓ 1/1 |
| VL53L5CX | [Caroleo et al. 2025](https://arxiv.org/abs/2503.03449), [Müller et al. 2022](https://arxiv.org/abs/2208.12624) | 0/7 độ lệch | ≈ 7/7, nhiễu 6,8 × |
| HC-SR04 | [Hunter 2023](https://doi.org/10.62962/001c.87939) | 15/30 độ lệch | ✓ 29/30 |
| MPU-6050 | [Rudyk et al. 2020](https://doi.org/10.3390/s20174841), [Xiong et al. 2017](https://doi.org/10.18280/mmc_a.900102) | 0,5 × nhiễu | ✓ |
| CubeMars AK60-6 | [StaccaToe 2024](https://arxiv.org/abs/2404.05039) | ✓ | ✓ |

Mô hình đã được sửa theo chính các số này, nên cột cuối khớp là đương nhiên. VL53L5CX nhiễu hơn vì trang chơi ngoài trời sáng còn họ đo trong nhà. Mọi con số nằm trong `site/lib/measured.js`, chạy lại bằng `node test/measured.mjs`.

Chưa kiểm chứng độc lập: Unitree L2, TF-Luna, AK70-10, M3508, M2006, Pololu 37D, độ nhiễu gia tốc của MPU-6050.

## Chỗ chưa tốt

- Robot không nhận lệnh 10 giây thì trang tạm dừng nó và ghi rõ. Policy của G1 không đứng yên được: nó trôi dần, khoảng 15 đến 21 giây thì ngã ở mép lối đi.

- ROS 2 mới thử giữa trang và `rosbridge_server`, chưa thử với Nav2 hay robot thật. Các tin mang giờ của mô phỏng, nên hãy đặt `use_sim_time`.
- Bộ Python cần MuJoCo 4.2 cho robot bàn chân phẳng. Bản cũ hơn đẩy ngang bàn chân ở chỗ hai ô đất giáp nhau: H1 đi được trên trang lại ngã sau 1,7 giây với bản 3.14.
- Bộ Python không đọc file cấu hình của các bộ huấn luyện. Thả chúng vào trang trước rồi lưu `policy.json`.
- Policy cần bản đồ độ cao thì được trang đưa độ cao thật của sân, không phải thứ cảm biến nhìn thấy. Cộng nhiễu vào đó được, nhưng chưa có vùng khuất.
- Nhiễu ở đầu vào của policy được rút mới ở từng bước. Sai số trôi dần hay đến trễ chưa có, còn dáng đi mẫu và ROS 2 vẫn nhận số đúng tuyệt đối.
- Ở Lối đá trong rừng thông (`loi-da`) có một mảng 3,8 m² sát lối đi LiDAR không thấy, phải nối từ xung quanh. Ngưỡng tự đặt là 2 m², nên sân này trượt bài kiểm tra đó.
- Khúc gỗ, pallet thấp hơn khoảng 80 cm chưa có khối cản, robot đi xuyên qua.
- LiDAR giả được chấm với 12 lượt quét thật ở mỗi sân, ngưỡng đặt trước khi chấm. Hai sân dùng để chỉnh thì đạt. Ba sân còn lại trượt ngưỡng 90 % cho tia chạm mặt đất, thấp nhất là Dốc rừng 77,9 %.
- Các lượt quét đó cùng chuyến đi với bản đồ. Phép chấm cho biết chỗ robot đã đi qua được dựng lại tốt, không nói gì về chỗ robot chưa thấy.
- Cây và xe là hình vẽ đặt vào chỗ LiDAR thấy có vật. Vật lý không dùng đến chúng.
- Map bạn mang vào không có số đo LiDAR nào. Loại bề mặt là đoán từ video hoặc do bạn chọn, độ bám là số công bố cho loại đó, tỷ lệ mét chỉ đúng bằng chiều cao camera hoặc số trong file. Trang ghi rõ map đang rơi vào trường hợp nào.
- Map tối đa 3 triệu ô, cỡ 85 × 85 m. Trang chưa đọc hộp nằm nghiêng, bậc thang làm bằng mesh và trần nhà trong cảnh MuJoCo.
- Chưa thử trên Safari, Firefox và điện thoại thật.
- File của hãng không ghi mô-men động cơ cho Husky và Jackal. Trang đoán mức vừa đủ làm bánh trượt trên đất khô.
- Lốp xe được mô phỏng bằng khối bo tròn, hơi mềm. Trong MuJoCo, bánh hình trụ cứng sẽ nảy lên khi trượt ngang trên mặt đất gồ ghề.
- Policy của G1 vẫn giẫm chân khi được lệnh đứng yên và trôi: 55 cm sau 4 giây trên sàn phẳng ở đây, 77 cm trên đúng mẫu robot mà nó được huấn luyện.
- Chân phẳng và bánh xe cũng lún, nhưng chưa ai so với robot thật. Cát giữ một độ cứng cho mọi cỡ đế, vì phép nén gốc không cho biết đế to nhỏ thì đổi ra sao. Tuyết thì mềm hơn dưới đế rộng. Bánh quay tại chỗ không tự đào hố. Lực đất ghì bánh đang lăn còn thô: từ gần 0 đến 2,7 lần công thức Bekker, trên tuyết dày 8 đến 15 cm thì chưa tới một nửa.
- Xe rẽ kiểu trượt bánh hay bị kẹt trong tuyết và bùn. Với kiểu "Tuyết rơi", Husky và Jackal kẹt 33 trên 36 lượt chạy 20 giây ở sáu sân, riêng sân đường nhựa là 3 trên 6. Đặt sân này thành bùn ướt thì Husky dừng ở mét 9,3 trên 13,6. Chỗ đó xe còn dư sức bám, nhưng người lái mẫu cho bánh một bên quay tít còn bên kia đứng yên. Trên mặt phẳng lý tưởng, cả hai xe vẫn giữ được tốc độ trong tuyết dày 8 cm.
- Robot ngã thì trang tính tiếp tới khi nó nằm yên, chỗ nào của thân chạm đất cũng lún. Bùn chỉ hút bàn chân, chưa hút thân khi nhấc lên.
- File robot không có khối va chạm ở chỗ chạm đất thì nền dưới nó vẫn cứng, trang sẽ báo.
- Trước bản này trang ghi ma sát 0,8 nhưng lại mô phỏng 1,0, vì MuJoCo lấy số lớn hơn giữa hai bề mặt mà robot mang sẵn số 1,0. Lỗi này đã sửa. Phim được quay trước khi sửa.
- Dáng đi mẫu khá đơn giản, có sân nó ngã. Cú ngã trong phim là một lần chạy thật.

## Các thư mục

| Thư mục | Có gì |
|---|---|
| `site/` | Trang web, sáu sân tập, các robot |
| `site/objects/` | 51 vật 3D miễn phí, đúng cỡ thật, xem [Vật 3D miễn phí](#vật-3d-miễn-phí) |
| `server/` | Cổng MCP và phần tải về, chạy bằng Node hoặc Cloudflare Workers |
| `kit/` | Môi trường Python nằm trong mỗi gói tải về |
| `test/`, `tools/` | Bài kiểm tra, các đoạn mã chuyển đổi robot |

Các chương trình dựng sân từ bản đồ LiDAR và từ video không nằm trong kho này.

## Vật 3D miễn phí

`site/objects/` có 51 mẫu để bạn dựng cảnh riêng: cọc tiêu, rào chắn, gờ chặn bánh, thùng rác, ghế đá, đèn đường, đồ văn phòng, xe cộ. Dùng trong lớp, trong bài báo hay trong sản phẩm đều được. 43 mẫu theo CC BY 4.0, bạn chỉ cần ghi tên "Real2Sim3D open asset library". 8 mẫu có tên bắt đầu bằng `ph_` lấy từ Poly Haven, theo CC0.

`list.json` ghi tên bằng hai thứ tiếng, loại và cỡ từng vật theo mét. File ở dạng `.glb`, đáy đặt tại gốc tọa độ, trục Y hướng lên. MuJoCo không đọc `.glb`, nên bạn đổi sang `.stl` trước (`pip install trimesh`):

```python
import trimesh
m = trimesh.load('site/objects/r2s_pallet_01.glb').to_geometry()              # mét, Y hướng lên
m.apply_transform([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1]])  # Z hướng lên như MuJoCo
m.export('pallet.stl')
```

Khi va chạm, MuJoCo lấy khối lồi bọc quanh mẫu. Vì vậy robot không chui được dưới gầm bàn hay vào nhà chờ xe buýt, trừ khi bạn tự thêm khối hộp. Chúng tôi đã thả cả 51 vật xuống sàn trong MuJoCo: 49 vật đứng vững. Thùng rác gắn cột và xe máy bị đổ, bạn cần cố định chúng. Cân nặng của các vật chưa có.

## Mang map của bạn vào

Trang mở được ba loại file, từ bảng Sân hoặc thả thẳng vào trang. Map ở lại trong trình duyệt của bạn. Trên real2dsim.com, bước kiểm map chỉ gửi về máy chủ các số đo để chấm (độ dốc, độ nhám, kết quả đi thử, chỗ và cỡ vài khối), không gửi map hay ảnh.

| Bạn có | Trang đọc được |
|---|---|
| Map của [Real2Sim3D](https://real2sim3d.com), file `.zip` hoặc chuyển thẳng từ tab đang mở | Cao độ, màu, khối cản và loại bề mặt từng ô. Loại bề mặt do Real2Sim3D đoán từ video |
| Cảnh MuJoCo: `.xml` kèm file cao độ, cả thư mục hoặc `.zip` | Height field, hộp đứng thẳng và mặt phẳng sàn. Height field có tên theo loại đất (`terrain_grass`, `terrain_mud`) thì nhận đúng loại đó, phần còn lại tính là bê tông. Mesh và robot trong cảnh bị bỏ ra, trang có ghi bao nhiêu |
| Gói map lưu từ trang này, `real2dsim_<id>.zip` | Đúng map đó |

Ô lưới của map giữ nguyên, từ 1 đến 6 cm, nên khe và rãnh sâu đúng như trong file. Chỉ map trên một triệu ô mới bị gộp thành ô 5 cm, và trang có ghi rõ.

File không ghi mặt sân làm bằng gì thì bạn chọn một trong 16 loại. Độ bám, nước đọng, băng và độ lún đi theo loại đó. Bạn cũng nên chọn map ở trong nhà hay ngoài trời, để mưa không rơi xuyên mái. Nút Lưu map cho ra gói map, nút gói Python cho ra cùng bộ file như các sân có sẵn.

### Một gói, một bộ nạp

Sân có sẵn, sân mới đăng và map bạn mang vào đều đi qua hàm `openMap` trong `site/lib/mapfile.js`. Một map là các file cùng tên:

| File | Có gì | Bắt buộc |
|---|---|---|
| `<id>.json` | cỡ, vạch xuất phát, lối đi, khối cản, số liệu, nguồn | có |
| `<id>.bin.gz` | cao độ theo mm, trạng thái từng ô, điểm cảnh | có |
| `<id>.surface.gz` | loại bề mặt từng ô, mỗi ô một byte | không, thiếu thì cả sân một loại |
| `<id>.jpg` | ảnh nhìn từ trên xuống, hướng bắc ở trên | không, thiếu thì tô theo bề mặt |
| `<id>.props.json`, `<id>.dots.gz`, `<model>.glb` | mẫu 3D, điểm mịn hơn cho cảm biến | không |

`site/lib/bring.js` đổi hai định dạng còn lại sang gói này.

### Đăng một map

```
node tools/add_map.mjs map.zip about.json picture.webp
node test/maps.mjs
node test/objects.mjs
```

`about.json` ghi tên map bằng hai thứ tiếng và nguồn của nó. Công cụ từ chối map chưa ai đối chiếu tỷ lệ mét, chưa ai ghi loại bề mặt, hoặc có giấy phép khác CC0, CC BY, CC BY-SA.

### Phần chỉ có trên real2dsim.com

Trang web có thêm một bước không nằm trong kho này. Nhập map xong, nó đo phần mặt đất camera thấy, bậc, độ gồ ghề và độ nghiêng. Sau đó robot mẫu đi thử lối đó lúc khô, mưa, băng và tuyết, để biết thời tiết có tác động lên map này không. Ở đó bạn đo được hai điểm trên map để so với thước dây, và đặt các vật trong `site/objects/` thành khối cản.

Mấy phần sau cũng chỉ chạy trên trang web: vết lún và bờ tuyết, bờ bùn mà chân và bánh để lại, một năm bốn mùa, ba mươi năm đất mòn, tuyết tan dưới robot, mài phẳng map nhập vào, và vẻ ướt hay phủ sương của mặt đất. Trang web còn có ảnh linh kiện thuộc về các hãng.

Không có những phần đó thì mọi thứ ở trên vẫn chạy.

## Đóng góp (Contributing)

Rất hoan nghênh các Pull Request nhỏ, rõ trọng tâm — ví dụ thêm cấu hình robot mới, bổ sung trình đọc cấu hình/checkpoint cho một framework policy (`site/lib/settings.js`, `site/lib/torch.js`, `site/lib/onnx.js`), sửa lỗi hoặc bổ sung kiểm thử.

- Thêm gì vào bảng trên trang hoặc vào file này thì đọc [DESIGN.md](DESIGN.md) trước. File đó ghi dùng khung nào, và `node test/frames.mjs` kiểm việc đó.
- Hãy chạy các bài kiểm thử liên quan (như `node test/words.mjs` khi sửa chữ song ngữ, `node test/server.mjs` / `node test/security_ip.mjs` khi sửa máy chủ, và `node test/robots.mjs` / `node test/policies.mjs` khi phù hợp) trước khi gửi PR.
- Tuân thủ đúng phân vùng giấy phép trong [LICENSES.md](LICENSES.md): sửa đổi ở các tệp lõi áp dụng **MPL-2.0**, sửa đổi ở giao diện/tiện ích/build/test áp dụng **Apache-2.0**, và giữ nguyên giấy phép gốc của toàn bộ tài sản bên thứ ba cùng `site/lib/known.js`.
- Nếu phát hiện vấn đề bảo mật hoặc quyền riêng tư, xem hướng dẫn báo cáo kín tại [SECURITY.md](SECURITY.md).

## Ủng hộ dự án

`real2dsim.com` không có tài khoản, không quảng cáo, và phần lõi mô phỏng mở theo MPL-2.0 / Apache-2.0. Nếu trang web hoặc bộ Python giúp ích cho lớp học, phòng thí nghiệm hay nhóm phát triển của bạn, bạn có thể ủng hộ chi phí hạ tầng, bộ chuẩn mở và kiểm chứng phần cứng thật qua [GitHub Sponsors](https://github.com/sponsors/Jokejoker-designer).

## Giấy phép

Kho này phát hành mã nguồn `real2dsim` theo mô hình mã nguồn mở 2 tầng và tôn trọng nguyên vẹn giấy phép gốc của mọi dữ liệu, mô hình bên thứ ba. Xem bảng phân vùng chi tiết trong [LICENSES.md](LICENSES.md) và [NOTICE](NOTICE).

- **Phần lõi kỹ thuật, mô phỏng, trình đọc policy, bộ Python và máy chủ:** [Mozilla Public License 2.0 (MPL-2.0)](LICENSE) (copyleft ở mức tệp: nếu sửa các tệp này thì phải chia sẻ lại phần sửa theo MPL-2.0).
- **Giao diện web, tiện ích, script build và bộ kiểm thử:** [Apache License 2.0 (Apache-2.0)](LICENSE-APACHE).
- **Sáu sân tập (`site/data/`):** [CC BY-SA 4.0](LICENSE-GROUNDS), theo trang dự án GrandTour. Cần ghi nguồn, nêu rõ thay đổi và giữ nguyên giấy phép CC BY-SA 4.0 khi chia sẻ bản chỉnh sửa.
- **Tài sản, thư viện và tham số bên thứ ba:** `site/lib/known.js` (`BSD-3-Clause`, Isaac Lab), MuJoCo (`Apache-2.0`), three.js (`MIT`), các mô hình robot/policy (`BSD-3-Clause`, `Apache-2.0`, `MIT`) và mẫu cảnh, vật 3D (`MIT`, `CC BY 4.0`, `CC0 1.0`) giữ nguyên giấy phép gốc như nêu trong [LICENSES.md](LICENSES.md).

real2Dsim là dự án độc lập. ETH Zurich, ANYbotics, Unitree, Booster Robotics, Clearpath Robotics và Google DeepMind không bảo trợ.

## Ghi nguồn

Dùng sân tập thì ghi GrandTour trước:

> GrandTour: A Legged Robotics Dataset in the Wild for Multi-Modal Perception and State Estimation. Robotic Systems Lab, ETH Zurich. [arXiv:2602.18164](https://arxiv.org/abs/2602.18164)

Rồi ghi mã chuyến đi (có trong bảng Nguồn và file `SOURCE.txt`), giấy phép CC BY-SA 4.0, và real2Dsim.
