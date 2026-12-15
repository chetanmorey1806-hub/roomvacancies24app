-- Lists the app needs to work. These are not sample rooms or students.

INSERT INTO room_categories (slug, name, sort_order) VALUES
  ('single', 'Single Room', 1),
  ('shared', 'Shared Room', 2),
  ('1bhk', '1 BHK', 3),
  ('2bhk', '2 BHK', 4),
  ('3bhk', '3 BHK', 5),
  ('pg', 'PG', 6),
  ('hostel', 'Hostel', 7),
  ('flat', 'Flat Sharing', 8);

INSERT INTO room_amenities (slug, name, sort_order) VALUES
  ('wifi', 'Wi-Fi', 1),
  ('bed', 'Bed', 2),
  ('wardrobe', 'Wardrobe', 3),
  ('bathroom', 'Attached bathroom', 4),
  ('kitchen', 'Kitchen', 5),
  ('washing', 'Washing machine', 6),
  ('fridge', 'Refrigerator', 7),
  ('ac', 'AC', 8),
  ('parking', 'Parking', 9),
  ('lift', 'Lift', 10),
  ('water', '24-hour water', 11),
  ('security', 'Security', 12),
  ('balcony', 'Balcony', 13),
  ('food', 'Food included', 14),
  ('electricity', 'Electricity included', 15),
  ('pets', 'Pet friendly', 16);

INSERT INTO cities (name, lat, lng, is_curated) VALUES
  ('Pune', 18.5204, 73.8567, 1),
  ('Pimpri-Chinchwad', 18.6298, 73.7997, 1),
  ('Mumbai', 19.076, 72.8777, 1),
  ('Navi Mumbai', 19.033, 73.0297, 1),
  ('Thane', 19.2183, 72.9781, 1),
  ('Nagpur', 21.1458, 79.0882, 1),
  ('Nashik', 19.9975, 73.7898, 1),
  ('Chhatrapati Sambhajinagar', 19.8762, 75.3433, 1),
  ('Kolhapur', 16.705, 74.2433, 1),
  ('Sangli', 16.8524, 74.5815, 1),
  ('Satara', 17.6805, 74.0183, 1),
  ('Solapur', 17.6599, 75.9064, 1),
  ('Ahilyanagar', 19.0948, 74.748, 1),
  ('Amravati', 20.932, 77.7523, 1),
  ('Nanded', 19.1383, 77.321, 1),
  ('Latur', 18.4088, 76.5604, 1),
  ('Jalgaon', 21.0077, 75.5626, 1),
  ('Akola', 20.7002, 77.0082, 1),
  ('Karad', 17.2885, 74.1844, 1),
  ('Baramati', 18.1515, 74.5777, 1);

INSERT INTO faq (question, answer, sort_order) VALUES
  ('Who can see room details?', 'Anyone can see the latest rooms. Full details, location and contact numbers are only for registered students.', 1),
  ('Does it cost anything to post a room?', 'No. Registered students can post rooms free of charge.', 2),
  ('Why must I verify my email before posting?', 'It helps stop fake posts. We send a 6-digit code to your email.', 3),
  ('Will everyone see my exact address?', 'Only if you choose that while posting. Otherwise students see the area and an approximate map location.', 4),
  ('Are the rooms checked by RoomVacancy24?', 'Not unless a room shows a Verified badge. Always visit the room and meet the roommates before paying.', 5);
