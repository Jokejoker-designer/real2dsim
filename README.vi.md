# real2Dsim

[![Robot đang đi trên nền caro phẳng thì bước sang lối rừng thật rồi ngã](site/media/fall.webp)](site/media/real2dsim_vi.mp4)

Lái robot có chân hoặc có bánh xe trên mặt đất đo từ nơi có thật, ngay trong trình duyệt. Vật lý là MuJoCo, chạy trên máy của bạn. Không cài gì, không cần tài khoản, không quảng cáo.

[Xem phim 47 giây](site/media/real2dsim_vi.mp4) · [English](README.md)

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

## Năm sân tập

Mỗi sân là một đoạn cắt từ bộ dữ liệu [GrandTour](https://huggingface.co/datasets/leggedrobotics/grand_tour_dataset), do robot ANYmal mang ba LiDAR đi đo.

| Sân | Tên trên trang | Độ dốc thường gặp quanh lối đi | Đoạn ANYmal đã đi |
|---|---|---|---|
| `duong-nhua` | Đường nhựa ven đồi | 3,6° | 13,1 m |
| `cong-truong` | Bãi công trường | 2,3° | 10,2 m |
| `loi-la-rung` | Lối lá rụng | 10° | 7,3 m |
| `loi-da` | Lối đá trong rừng thông | 13,5° | 9,5 m |
| `doc-rung` | Dốc rừng | 17,9° | 10,1 m |

Độ cao mặt đất là số đo LiDAR, ô 5 cm. Ô nào không có điểm thì nối từ ô sát bên, xa nhất 0,65 m, xa hơn nữa thì để trống. Bảng Nguồn trên trang ghi rõ từng sân đo được bao nhiêu phần.

Ma sát và độ lún chưa đo. Ma sát đang để 0,8 cho mọi chỗ, mặt đất cứng trừ khi bạn bật nền lún.

## Các robot

Trang có sẵn năm robot. Mỗi số là số lần đi hết lối của ANYmal trong bốn lần chạy. Bốn lần xuất phát lệch nhau vài cm và vài độ, mỗi lần có 90 giây mô phỏng.

| Robot | Đường nhựa | Bãi công trường | Lối lá rụng | Lối đá | Dốc rừng |
|---|---|---|---|---|---|
| Unitree Go2, bốn chân, dáng đi mẫu của trang | 4 | 4 | 4 | 2 | 2 |
| Unitree G1, hình người, policy đã huấn luyện của [MuJoCo Playground](https://github.com/google-deepmind/mujoco_playground) | 3 | 0 | 0 | 0 | 0 |
| Booster T1, hình người, policy đã huấn luyện của MuJoCo Playground | 4 | 0 | 0 | 0 | 0 |
| Clearpath Husky A200, bốn bánh, bộ lái mẫu của trang | 4 | 1 | 4 | 4 | 0 |
| Clearpath Jackal J100, bốn bánh, bộ lái mẫu của trang | 4 | 0 | 3 | 0 | 0 |

Chạy lại bằng `STARTS=4 node test/robots.mjs`. Robot hình người thì ngã, còn xe thì kẹt do cấn gầm hoặc có bánh hổng khỏi đất.

Hai policy hình người được tác giả huấn luyện trên sàn phẳng hoặc hơi gồ ghề. Đưa robot hình người qua bốn sân kia là việc chưa ai làm ở đây, hợp làm đồ án.

## Làm được gì

- Nạp URDF của bạn, robot có chân hay có bánh xe đều được, kèm mesh `.stl`, `.obj`, `.dae`, thả cả thư mục hoặc file zip. Trang đoán lực động cơ, độ cứng khớp và thế đứng, đánh dấu chỗ nào là đoán, bạn sửa lại được.
- Lái bằng W A S D, hoặc chạy policy: viết JavaScript ngay trên trang, nạp mạng đã huấn luyện kèm file cấu hình của nó, dùng chương trình Python trên máy bạn, hoặc nối ROS 2. Xem mục "Nạp policy của bạn".
- Đặt các tầng quanh policy: tầng dẫn đường ra lệnh, đoạn mã thứ hai điều khiển tay, động cơ yếu hơn hoặc trễ hơn lúc huấn luyện. Xem mục "Bốn tầng".
- Mở sơ đồ khối để thấy policy đọc gì, trả ra gì và sống nhờ đâu. Robot ngã thì bấm hỏi vì sao. Xem mục "Vì sao ngã?".
- Gắn một trong mười cảm biến giả, từ HC-SR04 đến Hesai XT32. Góc nhìn, số tia và độ nhiễu lấy theo tài liệu hãng, số nào phải đoán thì có ghi. Trên map của bạn, cảm biến còn thấy các vật đã đặt, đúng theo hình mẫu 3D.
- Bật thời tiết, tự chỉnh hoặc bốc ngẫu nhiên từ ôn hòa tới khắc nghiệt: mưa ngấm xuống và đọng ở chỗ trũng, gió giật, tuyết, băng, sương mù. Độ bám, đất mềm, lực đẩy vào robot và cảm biến đổi theo. Không số nào đo tại các sân này: trong 105 số độ bám, 36 số có phép đo đã công bố cho loại bề mặt đó, 7 số đo bằng lốp xe, 62 số là ước lượng.
- Tải sân về, huấn luyện bằng Python và MuJoCo trên máy mình. Policy nhận cùng những con số như trên trang, và bộ Python đọc được file `policy.json` trang lưu ra.
- Mang map nhà bạn, ngõ nhà bạn hoặc một cảnh MuJoCo vào. Xem mục "Mang map của bạn vào".
- Nối trợ lý AI qua MCP ở địa chỉ `/mcp`. Trợ lý phải cho bạn đọc luật và dùng dòng ghi nguồn do chính bạn viết.

```
pip install mujoco numpy
python real2dsim_env.py --sensor xt32
python real2dsim_env.py --weather storm
python real2dsim_env.py --policy my.onnx --settings policy.json --speed 0.5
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

"Đi được" nghĩa là 16 giây trên sàn phẳng không ngã, và đạt ít nhất một nửa tốc độ yêu cầu 0,5 m/s. Không nhập tay số nào. Robot là file URDF do hãng hoặc các dự án này công bố: A1, Go1, Go2, Go2W, B2, B2W, G1, H1, H1_2, ANYmal B, C, D, Lite3, D1, L4W4, TITA, GR1T1, GR1T2 và Berkeley Humanoid. Đi được trên sàn phẳng chưa có nghĩa là qua được năm sân thật.

Mười policy chưa đi được: tám mạng của ANYmal, A1, Go1, Go2 đứng vững nhưng không tiến lên khi nhận lệnh đi sau lúc đứng yên. Hai mạng Cassie không khớp với file URDF chúng tôi tìm được, vì tên khớp khác nhau. Chưa rõ tám mạng đầu có như vậy trong Isaac Lab hay không.

- Trang còn đọc `_config.py` của legged_gym và mạng GRU, CNN dạng ONNX. Phần này mới so số với một chương trình thứ hai hoặc onnxruntime, chưa cho robot đi thử bằng policy đã công bố.
- **[Experimental / Untested]** Đã có phần đọc checkpoint `rl_games` và `Stable-Baselines3` trong `site/lib/torch.js` nhưng chưa chạy thử với file thật nào.
- Không có file cấu hình thì trang thử các cách đọc quen thuộc, giữ cách đi tốt nhất và ghi rõ là đoán.
- File không khớp thì trang từ chối, nói lý do, robot giữ thế đứng. Dáng đi mẫu không bao giờ chạy thay.
- Nút "Lưu policy.json" ghi mọi thứ trang đã hiểu vào một file, thả lại là dùng được.
- Policy bám theo chuyển động mẫu, như bài nhảy, thì bị từ chối.

Tự kiểm với file của bạn: `node test/policies.mjs cases.json`. Policy và robot trong bảng không nằm trong kho này.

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

## Chỗ chưa tốt

- Robot không nhận lệnh 10 giây thì trang tạm dừng nó và ghi rõ. Policy của G1 không đứng yên được: nó trôi dần, khoảng 15 đến 21 giây thì ngã ở mép lối đi.

- ROS 2 mới thử giữa trang và `rosbridge_server`, chưa thử với Nav2 hay robot thật. Các tin mang giờ của mô phỏng, nên hãy đặt `use_sim_time`.
- Bộ Python cần MuJoCo 4.2 cho robot bàn chân phẳng. Bản cũ hơn đẩy ngang bàn chân ở chỗ hai ô đất giáp nhau: H1 đi được trên trang lại ngã sau 1,7 giây với bản 3.14.
- Bộ Python không đọc file cấu hình của các bộ huấn luyện. Thả chúng vào trang trước rồi lưu `policy.json`.
- Policy cần bản đồ độ cao thì được trang đưa độ cao thật của sân, không phải thứ cảm biến nhìn thấy.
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
- Nền lún chỉ dùng được cho robot bốn chân có bàn chân tròn.
- Trước bản này trang ghi ma sát 0,8 nhưng lại mô phỏng 1,0, vì MuJoCo lấy số lớn hơn giữa hai bề mặt mà robot mang sẵn số 1,0. Lỗi này đã sửa. Phim được quay trước khi sửa.
- Dáng đi mẫu khá đơn giản, có sân nó ngã. Cú ngã trong phim là một lần chạy thật.

## Các thư mục

| Thư mục | Có gì |
|---|---|
| `site/` | Trang web, năm sân tập, năm robot |
| `server/` | Cổng MCP và phần tải về, chạy bằng Node hoặc Cloudflare Workers |
| `kit/` | Môi trường Python nằm trong mỗi gói tải về |
| `test/`, `tools/` | Bài kiểm tra, các đoạn mã chuyển đổi robot |

Các chương trình dựng sân từ bản đồ LiDAR và từ video không nằm trong kho này.

## Mang map của bạn vào

Trang mở được ba loại file, từ bảng Sân hoặc thả thẳng vào trang. Map ở lại trong trình duyệt của bạn. Trên real2dsim.com, bước kiểm map chỉ gửi về máy chủ các số đo để chấm (độ dốc, độ nhám, kết quả đi thử, chỗ và cỡ vài khối), không gửi map hay ảnh.

| Bạn có | Trang đọc được |
|---|---|
| Map của [Real2Sim3D](https://real2sim3d.com), file `.zip` hoặc chuyển thẳng từ tab đang mở | Cao độ, màu, khối cản và loại bề mặt từng ô. Loại bề mặt do Real2Sim3D đoán từ video |
| Cảnh MuJoCo: `.xml` kèm file cao độ, cả thư mục hoặc `.zip` | Height field, hộp đứng thẳng và mặt phẳng sàn. Mesh và robot trong cảnh bị bỏ ra, trang có ghi bao nhiêu |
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

Trang web có thêm một bước không nằm trong kho này. Nhập map xong, nó đo phần mặt đất camera thấy, bậc, độ gồ ghề và độ nghiêng. Sau đó robot mẫu đi thử lối đó lúc khô, mưa, băng và tuyết, để biết thời tiết có tác động lên map này không. Ở đó bạn đo được hai điểm trên map để so với thước dây, và đặt thêm vật có mẫu 3D, có khối cản. Không có bước này thì mọi thứ ở trên vẫn chạy.

## Đóng góp (Contributing)

Rất hoan nghênh các Pull Request nhỏ, rõ trọng tâm — ví dụ thêm cấu hình robot mới, bổ sung trình đọc cấu hình/checkpoint cho một framework policy (`site/lib/settings.js`, `site/lib/torch.js`, `site/lib/onnx.js`), sửa lỗi hoặc bổ sung kiểm thử.

- Hãy chạy các bài kiểm thử liên quan (như `node test/words.mjs` khi sửa chữ song ngữ, `node test/robots.mjs` hoặc `node test/policies.mjs` khi phù hợp) trước khi gửi PR.
- Tuân thủ đúng phân vùng giấy phép trong [LICENSES.md](LICENSES.md): sửa đổi ở các tệp lõi áp dụng **MPL-2.0**, sửa đổi ở giao diện/tiện ích/build/test áp dụng **Apache-2.0**, và giữ nguyên giấy phép gốc của toàn bộ tài sản bên thứ ba cùng `site/lib/known.js`.

## Giấy phép

Kho này phát hành mã nguồn `real2dsim` theo mô hình mã nguồn mở 2 tầng và tôn trọng nguyên vẹn giấy phép gốc của mọi dữ liệu, mô hình bên thứ ba. Xem bảng phân vùng chi tiết trong [LICENSES.md](LICENSES.md) và [NOTICE](NOTICE).

- **Phần lõi kỹ thuật, mô phỏng, trình đọc policy, bộ Python và máy chủ:** [Mozilla Public License 2.0 (MPL-2.0)](LICENSE) (copyleft ở mức tệp: nếu sửa các tệp này thì phải chia sẻ lại phần sửa theo MPL-2.0).
- **Giao diện web, tiện ích, script build và bộ kiểm thử:** [Apache License 2.0 (Apache-2.0)](LICENSE-APACHE).
- **Năm sân tập (`site/data/`):** [CC BY-SA 4.0](LICENSE-GROUNDS), theo trang dự án GrandTour. Cần ghi nguồn, nêu rõ thay đổi và giữ nguyên giấy phép CC BY-SA 4.0 khi chia sẻ bản chỉnh sửa.
- **Tài sản, thư viện và tham số bên thứ ba:** `site/lib/known.js` (`BSD-3-Clause`, Isaac Lab), MuJoCo (`Apache-2.0`), three.js (`MIT`), các mô hình robot/policy (`BSD-3-Clause`, `Apache-2.0`, `MIT`) và mẫu cảnh (`MIT`, `CC BY 4.0`) giữ nguyên giấy phép gốc như nêu trong [LICENSES.md](LICENSES.md).

real2Dsim là dự án độc lập. ETH Zurich, ANYbotics, Unitree, Booster Robotics, Clearpath Robotics và Google DeepMind không bảo trợ.

## Ghi nguồn

Dùng sân tập thì ghi GrandTour trước:

> GrandTour: A Legged Robotics Dataset in the Wild for Multi-Modal Perception and State Estimation. Robotic Systems Lab, ETH Zurich. [arXiv:2602.18164](https://arxiv.org/abs/2602.18164)

Rồi ghi mã chuyến đi (có trong bảng Nguồn và file `SOURCE.txt`), giấy phép CC BY-SA 4.0, và real2Dsim.
